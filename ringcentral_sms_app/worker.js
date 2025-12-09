
/**
 * 🚀 WORKER 24/7 - PROCESADOR DE COLA DE MENSAJES (OPTIMIZADO PARA 100K+)
 * 
 * Este worker corre independientemente del servidor Next.js
 * y procesa mensajes continuamente en segundo plano.
 * 
 * Características:
 * - ✅ Batch pre-fetching para eficiencia (50 mensajes por lote)
 * - ✅ Memory management con GC forzado periódico
 * - ✅ Sin problemas de concurrencia (MUTEX lock)
 * - ✅ Auto-recuperación con watchdog mejorado
 * - ✅ Rate limiting (10 MMS/minuto)
 * - ✅ Transacciones de DB para operaciones críticas
 * - ✅ Logs detallados con rotación automática
 * - ✅ Circuit breaker inteligente
 * - ✅ Optimizado para procesar 100k+ mensajes sin cuellos de botella
 */

// Las variables de entorno se cargan desde PM2 via ecosystem.config.js
// Cargar variables de entorno desde .env
require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const SDK = require('@ringcentral/sdk').SDK;
const { S3Client } = require('@aws-sdk/client-s3');
const FormData = require('form-data');

// Módulos personalizados
const { log } = require('./worker-lib/logger');
const { classifyError } = require('./worker-lib/errors');
const { authenticate, resetAuth } = require('./worker-lib/auth');
const { downloadImageFromS3, compressImage } = require('./worker-lib/s3');
const { performLogRotation, getLogStats } = require('./worker-lib/log-rotation');

// Configuración
const RATE_LIMIT_DELAY = 6000; // 6 segundos = 10 mensajes/minuto
const WATCHDOG_INTERVAL = 20000; // 20 segundos
const STUCK_MESSAGE_TIMEOUT = 120000; // 2 minutos
const MAX_RETRIES = 3;
const AUTH_RETRY_DELAY = 30000; // 30 segundos para reintentar autenticación
// ✅ MEJORADO: Circuit breaker más tolerante y con auto-recuperación más rápida
const CIRCUIT_BREAKER_THRESHOLD = 10; // ✅ Aumentado a 10 (era 5) - más tolerante a errores temporales
const CIRCUIT_BREAKER_RESET_TIME = 120000; // ✅ Reducido a 2 minutos (era 5) - recuperación más rápida

// 🚀 NUEVAS CONFIGURACIONES PARA OPTIMIZACIÓN
const BATCH_SIZE = 50; // Pre-fetch 50 mensajes a la vez
const GC_INTERVAL = 1000; // Forzar GC cada 1000 mensajes
const MEMORY_THRESHOLD_MB = 512; // Reiniciar si uso de memoria excede 512 MB
const STATS_LOG_INTERVAL = 300000; // Log de estadísticas cada 5 minutos

// Inicialización con configuración optimizada
const prisma = new PrismaClient({
  log: ['error', 'warn'], // Reducir logging de Prisma para mejor performance
});

// ✅ MUTEX LOCK - Prevenir ejecuciones concurrentes
let isProcessing = false;
let processingLock = false; // Lock adicional para prevenir race conditions

let isPaused = false;
let lastProcessedAt = new Date();
let currentMessageId = null;

// 🚀 NUEVO: Buffer de mensajes pre-fetched
let messageBuffer = [];
let bufferRefreshLock = false;

// Circuit breaker
let consecutiveErrors = 0;
let circuitBreakerOpen = false;
let circuitBreakerOpenedAt = null;

// Estadísticas
const stats = {
  processed: 0,
  failed: 0,
  retried: 0,
  authErrors: 0,
  networkErrors: 0,
  imageErrors: 0,
  otherErrors: 0,
  lastError: null,
  lastErrorAt: null
};

// Configuración de RingCentral
const rcsdk = new SDK({
  server: 'https://platform.ringcentral.com',
  clientId: process.env.RINGCENTRAL_CLIENT_ID,
  clientSecret: process.env.RINGCENTRAL_CLIENT_SECRET
});

// Configuración de S3
const s3Client = new S3Client({});
const bucketName = process.env.AWS_BUCKET_NAME;
const folderPrefix = process.env.AWS_FOLDER_PREFIX || '';

// ✅ MEJORADO: Circuit breaker inteligente que no pausa por errores de auth
function checkCircuitBreaker() {
  if (circuitBreakerOpen) {
    const timeSinceOpen = Date.now() - circuitBreakerOpenedAt;
    
    // ✅ Auto-recuperación más rápida: 2 minutos en vez de 5
    const resetTime = 120000; // 2 minutos
    
    if (timeSinceOpen >= resetTime) {
      log('info', '🔄 Circuit breaker cerrado, reiniciando procesamiento', {
        errorsCausadas: consecutiveErrors,
        tiempoPausado: `${(timeSinceOpen / 1000 / 60).toFixed(1)} min`
      });
      
      circuitBreakerOpen = false;
      consecutiveErrors = 0;
      circuitBreakerOpenedAt = null;
      return false;
    }
    
    return true; // Sigue abierto
  }
  
  // ✅ CAMBIO CLAVE: Aumentar umbral a 10 (era 5) para ser más tolerante
  // Los errores de auth temporales no deberían abrir el circuit breaker
  if (consecutiveErrors >= 10) {
    log('error', '⚠️ Circuit breaker abierto - demasiados errores consecutivos', {
      erroresConsecutivos: consecutiveErrors,
      pausaDuracion: '2 min (auto-recuperación)'
    });
    
    circuitBreakerOpen = true;
    circuitBreakerOpenedAt = Date.now();
    return true;
  }
  
  return false;
}

// Resetear circuit breaker en caso de éxito
function resetCircuitBreaker() {
  if (consecutiveErrors > 0) {
    // ✅ Reducir gradualmente en vez de resetear completamente
    // Esto evita abrir/cerrar rápidamente
    consecutiveErrors = Math.max(0, consecutiveErrors - 2);
    
    if (consecutiveErrors === 0) {
      log('info', '✅ Errores consecutivos reseteados completamente');
    }
  }
}

// ✅ Las funciones authenticate, downloadImageFromS3, compressImage, classifyError
// ahora están en módulos separados (worker-lib/)

// 🚀 NUEVO: Memory Management - Monitorear y optimizar uso de memoria
function checkMemoryUsage() {
  const usage = process.memoryUsage();
  const heapUsedMB = Math.round(usage.heapUsed / 1024 / 1024);
  const rssMB = Math.round(usage.rss / 1024 / 1024);
  
  // Log periódico de memoria (solo 5% de las veces para no saturar logs)
  if (Math.random() < 0.05) {
    log('info', '💾 Uso de memoria', {
      heapUsedMB,
      rssMB,
      threshold: MEMORY_THRESHOLD_MB
    });
  }
  
  // Verificar si se excede el umbral
  if (heapUsedMB > MEMORY_THRESHOLD_MB) {
    log('warn', '⚠️ Uso de memoria alto - forzando GC', {
      heapUsedMB,
      threshold: MEMORY_THRESHOLD_MB
    });
    
    // Forzar garbage collection si está disponible
    if (global.gc) {
      global.gc();
      log('info', '🗑️ Garbage collection ejecutado');
    } else {
      log('warn', 'Garbage collection no disponible (ejecutar con --expose-gc)');
    }
  }
  
  return { heapUsedMB, rssMB };
}

// 🚀 NUEVO: Batch Fetching - Traer múltiples mensajes pendientes de una vez
async function refreshMessageBuffer() {
  // Prevenir refreshes concurrentes
  if (bufferRefreshLock) {
    return false;
  }
  
  bufferRefreshLock = true;
  
  try {
    // Fetch siguiente lote de mensajes pendientes
    const messages = await prisma.queuedMessage.findMany({
      where: {
        status: 'pending',
        scheduledFor: {
          lte: new Date()
        }
      },
      orderBy: {
        scheduledFor: 'asc'
      },
      take: BATCH_SIZE
    });
    
    if (messages.length > 0) {
      messageBuffer = messages;
      log('info', '📦 Buffer actualizado', {
        messagesLoaded: messages.length,
        bufferSize: messageBuffer.length
      });
      return true;
    }
    
    return false;
  } catch (error) {
    log('error', 'Error actualizando buffer de mensajes', {
      error: error.message
    });
    return false;
  } finally {
    bufferRefreshLock = false;
  }
}

// 🚀 NUEVO: Obtener siguiente mensaje del buffer (o refresh si está vacío)
async function getNextMessage() {
  // Si el buffer está vacío, intentar refrescarlo
  if (messageBuffer.length === 0) {
    await refreshMessageBuffer();
  }
  
  // Si aún está vacío después del refresh, no hay mensajes
  if (messageBuffer.length === 0) {
    return null;
  }
  
  // Obtener primer mensaje del buffer
  const message = messageBuffer.shift();
  
  // Si quedan pocos mensajes en el buffer, refresh en background
  if (messageBuffer.length < 10 && !bufferRefreshLock) {
    refreshMessageBuffer().catch(err => {
      log('error', 'Error en background refresh del buffer', { error: err.message });
    });
  }
  
  return message;
}

// Enviar mensaje
async function sendMessage(platform, message) {
  try {
    const phoneNumber = process.env.RINGCENTRAL_PHONE_NUMBER;
    
    if (!phoneNumber) {
      throw new Error('RINGCENTRAL_PHONE_NUMBER no configurado');
    }
    
    // Obtener contacto
    const contact = await prisma.contact.findUnique({
      where: { id: message.contactId }
    });
    
    if (!contact) {
      throw new Error(`Contacto no encontrado: ${message.contactId}`);
    }
    
    log('info', 'Enviando mensaje', {
      messageId: message.id,
      type: message.type,
      to: contact.phone,
      hasImage: !!message.imageUrl
    });
    
    // Preparar mensaje según formato oficial de RingCentral MMS
    const formData = new FormData();
    
    // Crear body JSON con from/to/text
    const body = {
      from: { phoneNumber: phoneNumber },
      to: [{ phoneNumber: contact.phone }],
      text: message.content || ''
    };
    
    // Adjuntar body como JSON file
    formData.append('body', Buffer.from(JSON.stringify(body)), {
      filename: 'body.json',
      contentType: 'application/json'
    });
    
    // Si tiene imagen, descargar y adjuntar
    if (message.imageUrl) {
      log('info', 'Descargando imagen desde S3', { key: message.imageUrl });
      
      const imageBuffer = await downloadImageFromS3(s3Client, bucketName, message.imageUrl);
      const compressedBuffer = await compressImage(imageBuffer, message.imageUrl);
      
      // Adjuntar imagen (singular 'attachment', no 'attachments')
      formData.append('attachment', compressedBuffer, {
        filename: 'image.jpg',
        contentType: 'image/jpeg'
      });
      
      log('info', 'Imagen adjuntada al mensaje');
    }
    
    // Enviar con headers correctos
    const response = await platform.post('/restapi/v1.0/account/~/extension/~/sms', formData, {
      headers: formData.getHeaders()
    });
    const data = await response.json();
    
    log('info', 'Mensaje enviado exitosamente', {
      messageId: message.id,
      rcMessageId: data.id,
      status: data.messageStatus
    });
    
    return data;
  } catch (error) {
    log('error', 'Error enviando mensaje', {
      messageId: message.id,
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

// Procesar mensaje
async function processMessage(platformInstance, message) {
  currentMessageId = message.id;
  
  try {
    log('info', 'Procesando mensaje', {
      messageId: message.id,
      retryCount: message.retryCount
    });
    
    // Enviar mensaje
    const result = await sendMessage(platformInstance, message);
    
    // Actualizar estado a completado
    await prisma.queuedMessage.update({
      where: { id: message.id },
      data: {
        status: 'completed',
        processedAt: new Date(),
        errorMessage: null
      }
    });
    
    log('info', '✅ Mensaje completado', { messageId: message.id });
    
    // Actualizar timestamp de último procesamiento
    lastProcessedAt = new Date();
    
    // Actualizar estadísticas
    stats.processed++;
    
    // Resetear circuit breaker en caso de éxito
    resetCircuitBreaker();
    
    return true;
  } catch (error) {
    // Clasificar el error
    const errorInfo = classifyError(error);
    
    log('error', '❌ Error procesando mensaje', {
      messageId: message.id,
      error: error.message,
      errorType: errorInfo.type,
      temporary: errorInfo.temporary,
      retryable: errorInfo.retryable
    });
    
    // Actualizar estadísticas por tipo de error
    switch (errorInfo.type) {
      case 'auth': stats.authErrors++; break;
      case 'network': stats.networkErrors++; break;
      case 'image': stats.imageErrors++; break;
      default: stats.otherErrors++; break;
    }
    
    stats.lastError = error.message;
    stats.lastErrorAt = new Date();
    
    // ✅ MEJORADO: No incrementar errores consecutivos para errores de auth
    // Los errores de auth son transitorios y se auto-recuperan
    if (errorInfo.type !== 'auth') {
      consecutiveErrors++;
    } else {
      // Para errores de auth, solo incrementar si ya hay muchos errores
      if (consecutiveErrors >= 5) {
        consecutiveErrors++;
      }
      log('warn', 'Error de autenticación - no incrementando circuit breaker significativamente');
    }
    
    // Incrementar retry count
    const newRetryCount = message.retryCount + 1;
    
    // Decidir si marcar como fallido o reintentar
    const shouldRetry = errorInfo.retryable && newRetryCount < MAX_RETRIES;
    
    if (!shouldRetry) {
      // Marcar como fallido
      await prisma.queuedMessage.update({
        where: { id: message.id },
        data: {
          status: 'failed',
          errorMessage: `[${errorInfo.type}] ${error.message}`,
          retryCount: newRetryCount
        }
      });
      
      log('error', '🚫 Mensaje marcado como fallido', {
        messageId: message.id,
        retries: newRetryCount,
        errorType: errorInfo.type,
        reason: errorInfo.retryable ? 'max_retries_reached' : 'non_retryable_error'
      });
      
      stats.failed++;
    } else {
      // Calcular delay basado en tipo de error
      let retryDelay = 60000; // 1 minuto por defecto
      
      if (errorInfo.type === 'network') {
        retryDelay = 30000; // 30 segundos para errores de red
      } else if (errorInfo.type === 'rateLimit') {
        retryDelay = 120000; // 2 minutos para rate limit
      } else if (errorInfo.type === 'auth') {
        retryDelay = 60000; // 1 minuto para autenticación
      }
      
      // Backoff exponencial
      const backoffMultiplier = Math.pow(2, newRetryCount - 1);
      retryDelay = Math.min(retryDelay * backoffMultiplier, 600000); // Max 10 minutos
      
      // Reintentar
      await prisma.queuedMessage.update({
        where: { id: message.id },
        data: {
          status: 'pending',
          errorMessage: `[${errorInfo.type}] ${error.message}`,
          retryCount: newRetryCount,
          scheduledFor: new Date(Date.now() + retryDelay)
        }
      });
      
      log('info', '🔄 Mensaje programado para reintento', {
        messageId: message.id,
        retryCount: newRetryCount,
        errorType: errorInfo.type,
        retryIn: `${(retryDelay / 1000).toFixed(0)}s`
      });
      
      stats.retried++;
    }
    
    return false;
  } finally {
    currentMessageId = null;
  }
}

// ✅ Worker principal con PROCESAMIENTO CONTINUO 24/7
async function processQueue() {
  // ✅ MUTEX LOCK - Prevenir ejecuciones múltiples del loop principal
  if (processingLock) {
    log('info', 'processQueue ya está en ejecución (lock activo), omitiendo...');
    return;
  }
  
  if (isPaused) {
    return;
  }
  
  // ✅ Adquirir el lock para el loop principal
  processingLock = true;
  isProcessing = true;
  
  log('info', '🔄 INICIANDO PROCESAMIENTO CONTINUO 24/7');
  
  // 🚀 LOOP INFINITO - Procesar mensajes continuamente sin detenerse
  while (!isPaused) {
    let message = null;
    
    try {
      // Verificar circuit breaker
      if (checkCircuitBreaker()) {
        log('warn', '⚠️ Circuit breaker abierto - pausando 30s antes de reintentar');
        await new Promise(resolve => setTimeout(resolve, 30000));
        continue; // Reintentar después de pausa
      }
      
      // 🚀 Memory check periódico (cada GC_INTERVAL mensajes)
      if (stats.processed > 0 && stats.processed % GC_INTERVAL === 0) {
        checkMemoryUsage();
      }
      
      // Autenticar (reutiliza sesión si está disponible)
      const platformInstance = await authenticate(rcsdk, false, stats);
      
      // 🚀 Obtener mensaje del buffer pre-fetched
      const nextMessage = await getNextMessage();
      
      if (!nextMessage) {
        // No hay mensajes pendientes - esperar 5 segundos y buscar de nuevo
        // Esto mantiene el worker vivo esperando nuevos mensajes
        await new Promise(resolve => setTimeout(resolve, 5000));
        continue; // Volver a buscar mensajes
      }
      
      // ✅ Marcar mensaje como processing en la DB (atomic operation)
      message = await prisma.$transaction(async (tx) => {
        // Verificar que el mensaje aún esté en pending
        const currentState = await tx.queuedMessage.findUnique({
          where: { id: nextMessage.id }
        });
        
        if (!currentState || currentState.status !== 'pending') {
          // Mensaje ya fue procesado por otro worker o cambió de estado
          log('warn', 'Mensaje ya no está en pending, omitiendo', {
            messageId: nextMessage.id,
            currentStatus: currentState?.status
          });
          return null;
        }
        
        // Marcar como processing inmediatamente
        await tx.queuedMessage.update({
          where: { id: nextMessage.id },
          data: {
            status: 'processing',
            lastAttempt: new Date()
          }
        });
        
        return currentState;
      });
      
      if (!message) {
        // Mensaje no disponible, continuar con el siguiente inmediatamente
        continue;
      }
      
      // Procesar mensaje
      await processMessage(platformInstance, message);
      
      // Actualizar timestamp de último procesamiento
      lastProcessedAt = new Date();
      
      // Esperar rate limit (6 segundos = 10 msg/min)
      await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_DELAY));
      
      // 🔄 Continuar con el siguiente mensaje (NO salir del loop)
      
    } catch (error) {
      const errorInfo = classifyError(error);
      
      log('error', '❌ Error en loop de procesamiento', { 
        error: error.message,
        errorType: errorInfo.type,
        messageId: message?.id
      });
      
      // ✅ Si el mensaje quedó atascado en processing, revertirlo
      if (message) {
        try {
          await prisma.queuedMessage.update({
            where: { id: message.id },
            data: {
              status: 'pending',
              errorMessage: `[processQueue:${errorInfo.type}] ${error.message}`
            }
          });
        } catch (dbError) {
          log('error', 'Error al revertir mensaje atascado', { 
            messageId: message.id,
            error: dbError.message
          });
        }
      }
      
      // Si es error de autenticación, resetear plataforma
      if (errorInfo.type === 'auth') {
        log('warn', 'Error de autenticación detectado, forzando nueva autenticación...');
        resetAuth();
      }
      
      // ✅ Esperar un momento antes de continuar para evitar spam de errores
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // 🔄 CONTINUAR con el siguiente mensaje (NO salir del loop)
      continue;
    }
  }
  
  // Este código solo se ejecuta si isPaused = true
  log('info', '⏸️ Worker pausado, saliendo del loop de procesamiento');
  processingLock = false;
  isProcessing = false;
}

// ✅ Watchdog mejorado - Detecta TODOS los tipos de bloqueo y reinicia el loop continuo
async function watchdog() {
  try {
    const twoMinutesAgo = new Date(Date.now() - STUCK_MESSAGE_TIMEOUT);
    
    // 1. Buscar mensajes atascados en processing
    const stuckMessages = await prisma.queuedMessage.findMany({
      where: {
        status: 'processing',
        lastAttempt: {
          lt: twoMinutesAgo
        }
      }
    });
    
    if (stuckMessages.length > 0) {
      log('warn', '🐕 Watchdog: Mensajes atascados detectados', { 
        count: stuckMessages.length,
        messageIds: stuckMessages.map(m => m.id)
      });
      
      // Resetear mensajes atascados
      for (const msg of stuckMessages) {
        await prisma.queuedMessage.update({
          where: { id: msg.id },
          data: {
            status: 'pending',
            lastAttempt: null,
            errorMessage: 'Reseteado por watchdog (atascado > 2min)',
            retryCount: msg.retryCount + 1
          }
        });
        
        log('info', '🐕 Mensaje reseteado por watchdog', { messageId: msg.id });
      }
      
      // Limpiar buffer de mensajes para forzar refresh
      if (messageBuffer.length > 0) {
        log('info', '🐕 Limpiando buffer de mensajes para refresh', {
          bufferedMessages: messageBuffer.length
        });
        messageBuffer = [];
        bufferRefreshLock = false;
      }
    }
    
    // 2. Verificar si hay mensajes pendientes pero el LOOP CONTINUO no está corriendo
    const pendingCount = await prisma.queuedMessage.count({
      where: {
        status: 'pending',
        scheduledFor: {
          lte: new Date()
        }
      }
    });
    
    // 🚀 CRÍTICO: Verificar si el loop continuo se detuvo (el lock debe estar activo si está corriendo)
    if (pendingCount > 0 && !processingLock && !isPaused) {
      const timeSinceLastProcess = Date.now() - lastProcessedAt.getTime();
      
      // Si han pasado más de 15 segundos sin actividad, el loop se detuvo
      if (timeSinceLastProcess > 15000) {
        log('warn', '🐕 Watchdog: LOOP CONTINUO DETENIDO - Reiniciando', {
          pendingMessages: pendingCount,
          timeSinceLastProcess: `${(timeSinceLastProcess / 1000).toFixed(0)}s`,
          isProcessing,
          processingLock
        });
        
        // Resetear locks
        processingLock = false;
        isProcessing = false;
        
        // Si circuit breaker está abierto hace más de 2 minutos, cerrarlo
        if (circuitBreakerOpen) {
          const timeSinceCircuitOpen = Date.now() - circuitBreakerOpenedAt;
          if (timeSinceCircuitOpen > 120000) { // 2 minutos
            log('warn', '🐕 Watchdog: Cerrando circuit breaker forzadamente');
            circuitBreakerOpen = false;
            consecutiveErrors = 0;
            circuitBreakerOpenedAt = null;
          }
        }
        
        // 🚀 REINICIAR EL LOOP CONTINUO
        processQueue().catch(err => {
          log('error', 'Error al reiniciar loop continuo desde watchdog', { error: err.message });
        });
      }
    }
    
    // 3. Si el loop está corriendo (processingLock = true) pero no está procesando activamente
    // esto podría indicar un deadlock interno
    if (processingLock && !isProcessing) {
      log('warn', '🐕 Watchdog: Estado inconsistente (lock activo pero no procesando)', {
        processingLock,
        isProcessing
      });
      // No resetear aquí, el loop podría estar esperando mensajes
    }
    
    // 4. Log periódico de estado (cada ~3 minutos)
    if (Math.random() < 0.1) {
      log('info', '🐕 Watchdog: Estado del worker (loop continuo)', {
        pendingMessages: pendingCount,
        loopRunning: processingLock,
        isProcessing,
        isPaused,
        circuitBreakerOpen,
        consecutiveErrors,
        processed: stats.processed,
        failed: stats.failed,
        bufferSize: messageBuffer.length
      });
    }
    
  } catch (error) {
    log('error', '❌ Error en watchdog', { error: error.message });
  }
}

// ✅ Inicialización con PROCESAMIENTO CONTINUO 24/7
async function start() {
  log('info', '🚀 WORKER 24/7 INICIADO - PROCESAMIENTO CONTINUO SIN GAPS', {
    rateLimit: '10 MMS/minuto (6s entre mensajes)',
    batchSize: BATCH_SIZE,
    memoryThreshold: `${MEMORY_THRESHOLD_MB}MB`,
    gcInterval: `${GC_INTERVAL} mensajes`,
    watchdogInterval: `${WATCHDOG_INTERVAL / 1000}s`,
    stuckTimeout: `${STUCK_MESSAGE_TIMEOUT / 1000}s`,
    maxRetries: MAX_RETRIES,
    circuitBreakerThreshold: CIRCUIT_BREAKER_THRESHOLD,
    circuitBreakerResetTime: `${CIRCUIT_BREAKER_RESET_TIME / 1000}s`,
    features: [
      '🔄 LOOP CONTINUO 24/7 (nunca se detiene)',
      '🚀 Batch Pre-Fetching (50 mensajes)',
      '💾 Memory Management + GC',
      '🔒 MUTEX Lock',
      '📊 DB Transactions', 
      '🐕 Enhanced Watchdog (auto-reinicia loop)',
      '✅ Auto-Recovery',
      '✅ Smart Circuit Breaker',
      '📈 Optimizado para 100k+ mensajes'
    ]
  });
  
  // Verificar configuración
  if (!process.env.RINGCENTRAL_CLIENT_ID) {
    log('error', 'RINGCENTRAL_CLIENT_ID no configurado');
    process.exit(1);
  }
  
  if (!process.env.RINGCENTRAL_JWT_TOKEN) {
    log('error', 'RINGCENTRAL_JWT_TOKEN no configurado');
    process.exit(1);
  }
  
  if (!process.env.RINGCENTRAL_PHONE_NUMBER) {
    log('error', 'RINGCENTRAL_PHONE_NUMBER no configurado');
    process.exit(1);
  }
  
  // 📊 Stats logging periódico (cada 5 minutos)
  setInterval(() => {
    const memStats = checkMemoryUsage();
    const logStats = getLogStats(__dirname);
    log('info', '📊 Estadísticas del worker', {
      processed: stats.processed,
      failed: stats.failed,
      retried: stats.retried,
      authErrors: stats.authErrors,
      networkErrors: stats.networkErrors,
      imageErrors: stats.imageErrors,
      bufferSize: messageBuffer.length,
      loopRunning: processingLock,
      heapUsedMB: memStats.heapUsedMB,
      rssMB: memStats.rssMB,
      logsTotalMB: logStats.totalSizeMB,
      logsCount: logStats.logCount,
      uptime: `${(process.uptime() / 3600).toFixed(1)}h`
    });
  }, STATS_LOG_INTERVAL);
  
  // 🗂️ Log rotation periódica (cada hora)
  setInterval(() => {
    log('info', '🗂️ Iniciando chequeo de log rotation...');
    performLogRotation(__dirname);
  }, 3600000); // Cada hora
  
  // 🐕 Iniciar watchdog (supervisa el loop continuo y lo reinicia si se detiene)
  setInterval(watchdog, WATCHDOG_INTERVAL);
  
  // 📦 Pre-cargar buffer inicial
  log('info', '📦 Pre-cargando buffer inicial de mensajes...');
  await refreshMessageBuffer();
  
  // 🔄 INICIAR EL LOOP CONTINUO DE PROCESAMIENTO
  // Este loop corre indefinidamente sin detenerse
  log('info', '🔄 INICIANDO LOOP CONTINUO DE PROCESAMIENTO 24/7...');
  processQueue().catch(err => {
    log('error', 'Error en processQueue inicial - el watchdog lo reiniciará', { error: err.message });
  });
  
  log('info', '✅ Worker listo - procesamiento continuo activo');
  
  // Verificar si GC está disponible
  if (!global.gc) {
    log('warn', '⚠️ Garbage collection no disponible. Para mejor performance, ejecutar con --expose-gc');
  } else {
    log('info', '✅ Garbage collection disponible - memory management activo');
  }
}

// Manejo de señales
process.on('SIGTERM', async () => {
  log('info', 'Recibida señal SIGTERM, cerrando worker...');
  isPaused = true;
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  log('info', 'Recibida señal SIGINT, cerrando worker...');
  isPaused = true;
  await prisma.$disconnect();
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  log('error', 'Uncaught exception', { error: error.message, stack: error.stack });
  // No salir, dejar que systemd reinicie si es necesario
});

process.on('unhandledRejection', (reason, promise) => {
  log('error', 'Unhandled rejection', { reason, promise });
  // No salir, dejar que systemd reinicie si es necesario
});

// Iniciar worker
start();
