
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';

// RingCentral API Configuration
const RINGCENTRAL_SERVER = 'https://platform.ringcentral.com';
const RINGCENTRAL_API_ENDPOINTS = {
  TOKEN: '/restapi/oauth/token',
  SMS: '/restapi/v1.0/account/~' + '/extension/~' + '/sms',
  MESSAGES: '/restapi/v1.0/account/~' + '/extension/~' + '/message-store',
  PHONE_NUMBERS: '/restapi/v1.0/account/~' + '/phone-number'
};

export interface SMSResult {
  id: string;
  status: string;
  to: string;
  from: string;
  message: string;
  messageStatus?: string;
  error?: string;
}

export class RingCentralService {
  private accessToken: string | null = null;
  private tokenExpiry: number = 0;
  private authenticated: boolean = false;
  private prisma: PrismaClient;
  private workerRunning: boolean = false;
  private workerPaused: boolean = false;
  private requestsPerMinute: number = 10; // 10 mensajes MMS por minuto = 6 segundos entre cada mensaje
  private delayBetweenRequests: number;
  private workerInterval: NodeJS.Timeout | null = null;
  private lastProcessedAt: Date | null = null;
  private watchdogInterval: NodeJS.Timeout | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.prisma = new PrismaClient();
    this.delayBetweenRequests = (60 * 1000) / this.requestsPerMinute; // 6,000ms = 6 segundos
    
    // DESACTIVADO: El worker ahora corre independientemente con PM2 en worker.js
    // NO iniciar worker automáticamente aquí para evitar conflictos
    // this.startWorker();
    
    console.log('🔧 RingCentralService inicializado (worker independiente con PM2)');
  }

  private async getAccessToken(): Promise<string> {
    // Check if token is still valid (with 5 minute buffer)
    if (this.accessToken && Date.now() < this.tokenExpiry - 300000) {
      return this.accessToken;
    }

    // Get new access token
    const jwtToken = process.env.RINGCENTRAL_JWT_TOKEN;
    const clientId = process.env.RINGCENTRAL_CLIENT_ID;
    const clientSecret = process.env.RINGCENTRAL_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('RINGCENTRAL_CLIENT_ID y RINGCENTRAL_CLIENT_SECRET son requeridos');
    }

    try {
      let body: string;
      
      if (jwtToken && jwtToken.length > 100) {
        // JWT authentication
        console.log('🔐 Autenticando con JWT...');
        body = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwtToken}`;
      } else {
        throw new Error('RINGCENTRAL_JWT_TOKEN es requerido. Por favor configúralo en la página de setup.');
      }

      const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      
      const response = await fetch(`${RINGCENTRAL_SERVER}${RINGCENTRAL_API_ENDPOINTS.TOKEN}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${authString}`
        },
        body
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response:', errorText);
        throw new Error(`Autenticación fallida: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      this.accessToken = data.access_token;
      this.tokenExpiry = Date.now() + (data.expires_in * 1000);
      
      console.log('✓ Autenticado exitosamente con RingCentral');
      return this.accessToken!;
    } catch (error: any) {
      console.error('❌ Error de autenticación RingCentral:', error);
      throw new Error(`Error de autenticación: ${error.message || 'Credenciales inválidas'}`);
    }
  }

  async authenticate(): Promise<void> {
    if (this.authenticated && this.accessToken && Date.now() < this.tokenExpiry - 300000) {
      return;
    }
    
    try {
      await this.getAccessToken();
      this.authenticated = true;
    } catch (error: any) {
      console.error('❌ Error de autenticación RingCentral:', error);
      throw new Error(`Error de autenticación: ${error.message || 'Credenciales inválidas'}`);
    }
  }

  async getAccountPhoneNumbers(): Promise<any[]> {
    await this.authenticate();
    
    if (!this.authenticated || !this.accessToken) {
      throw new Error('No autenticado con RingCentral');
    }
    
    try {
      const response = await fetch(`${RINGCENTRAL_SERVER}${RINGCENTRAL_API_ENDPOINTS.PHONE_NUMBERS}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch phone numbers: ${response.status}`);
      }
      
      const data = await response.json();
      return data.records || [];
    } catch (error: any) {
      console.error('❌ Error fetching phone numbers:', error);
      return [];
    }
  }

  async getInboundMessages(dateFrom?: string): Promise<any[]> {
    await this.authenticate();
    
    if (!this.authenticated || !this.accessToken) {
      throw new Error('No autenticado con RingCentral');
    }
    
    try {
      // Si no se proporciona fecha, obtener mensajes de las últimas 24 horas
      const fromDate = dateFrom || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      
      // RingCentral API expects comma-separated values for multiple message types
      const params = new URLSearchParams({
        direction: 'Inbound',
        messageType: 'SMS', // Solo SMS por ahora, MMS puede causar problemas
        dateFrom: fromDate,
        perPage: '100'
      });

      console.log(`📥 Obteniendo mensajes entrantes desde ${fromDate}`);

      const response = await fetch(`${RINGCENTRAL_SERVER}${RINGCENTRAL_API_ENDPOINTS.MESSAGES}?${params}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Error response: ${errorText}`);
        throw new Error(`Failed to fetch messages: ${response.status}`);
      }
      
      const data = await response.json();
      console.log(`✓ Obtenidos ${data.records?.length ?? 0} mensajes entrantes`);
      
      // Log the first message to see the structure (including "to" field)
      if (data.records && data.records.length > 0) {
        console.log('📋 Primer mensaje (muestra):', JSON.stringify(data.records[0], null, 2));
      }
      
      return data.records || [];
    } catch (error: any) {
      console.error('❌ Error fetching inbound messages:', error);
      throw error;
    }
  }

  async syncInboundMessages(): Promise<{ synced: number; errors: number }> {
    try {
      const messages = await this.getInboundMessages();
      let synced = 0;
      let errors = 0;

      for (const msg of messages) {
        try {
          // Verificar si el mensaje ya existe
          const existingMessage = await this.prisma.message.findFirst({
            where: { ringcentralId: msg.id?.toString() }
          });

          if (existingMessage) {
            continue; // Ya existe, saltar
          }

          // Obtener el número de teléfono del remitente
          const fromPhone = msg.from?.phoneNumber;
          if (!fromPhone) continue;

          // IMPORTANTE: Extraer el número al que fue enviado el mensaje (nuestro número)
          // Este es el número que debemos usar para enviar SMS
          const toPhone = msg.to?.[0]?.phoneNumber;
          if (toPhone && !process.env.RINGCENTRAL_PHONE_NUMBER) {
            console.log(`📱 Número detectado desde mensajes entrantes: ${toPhone}`);
            // Guardar este número para usarlo en el envío
            process.env.RINGCENTRAL_PHONE_NUMBER = toPhone;
          }

          // Buscar o crear contacto
          let contact = await this.prisma.contact.findFirst({
            where: { phone: fromPhone }
          });

          if (!contact) {
            // Crear nuevo contacto
            contact = await this.prisma.contact.create({
              data: {
                name: msg.from?.name || fromPhone,
                phone: fromPhone
              }
            });
          }

          // Obtener el texto del mensaje
          let messageText = msg.subject || '';
          
          // Obtener attachments (para MMS)
          let imageUrl = null;
          if (msg.attachments && msg.attachments.length > 0) {
            // Solo guardamos la referencia del primer attachment
            imageUrl = msg.attachments[0].uri;
          }

          // Obtener el número de destino (nuestro número de RingCentral)
          const toNumber = msg.to?.[0]?.phoneNumber || null;
          
          // Guardar el mensaje
          await this.prisma.message.create({
            data: {
              contactId: contact.id,
              content: messageText,
              imageUrl: imageUrl,
              status: 'received',
              ringcentralId: msg.id?.toString(),
              type: msg.type === 'MMS' ? 'mms' : 'sms',
              direction: 'inbound',
              toNumber: toNumber, // Guardar el número de RingCentral que recibió el mensaje
              sentAt: new Date(msg.creationTime)
            }
          });

          synced++;
        } catch (error) {
          console.error('Error syncing message:', error);
          errors++;
        }
      }

      console.log(`✓ Sincronizados ${synced} mensajes entrantes, ${errors} errores`);
      return { synced, errors };
    } catch (error: any) {
      console.error('❌ Error syncing inbound messages:', error);
      throw error;
    }
  }

  private async detectPhoneNumber(): Promise<string | null> {
    // Intentar obtener el número desde la variable de entorno
    let phoneNumber = process.env.RINGCENTRAL_PHONE_NUMBER?.trim();
    if (phoneNumber && phoneNumber.length > 5) {
      console.log(`   📱 Usando número de variable de entorno: ${phoneNumber}`);
      return phoneNumber;
    }

    // Intentar detectar el número desde mensajes entrantes en la base de datos
    try {
      const inboundMessage = await this.prisma.message.findFirst({
        where: {
          direction: 'inbound',
          toNumber: {
            not: null
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      if (inboundMessage?.toNumber) {
        const detectedNumber = inboundMessage.toNumber;
        console.log(`   🔍 Número detectado desde mensajes entrantes: ${detectedNumber}`);
        // Guardar para uso futuro en esta sesión
        process.env.RINGCENTRAL_PHONE_NUMBER = detectedNumber;
        return detectedNumber;
      }
    } catch (error) {
      console.error('   ⚠️ Error detectando número desde base de datos:', error);
    }

    // Si no hay mensajes entrantes, intentar obtener del API de RingCentral
    try {
      console.log('   🔍 Intentando detectar número desde API de RingCentral...');
      const messages = await this.getInboundMessages();
      if (messages.length > 0 && messages[0].to?.[0]?.phoneNumber) {
        const detectedNumber = messages[0].to[0].phoneNumber;
        console.log(`   ✅ Número detectado desde API: ${detectedNumber}`);
        // Guardar para uso futuro
        process.env.RINGCENTRAL_PHONE_NUMBER = detectedNumber;
        return detectedNumber;
      }
    } catch (error) {
      console.error('   ⚠️ Error detectando número desde API:', error);
    }

    return null;
  }

  async sendSMS(phone: string, message: string): Promise<SMSResult> {
    // Forzar renovación de token antes de enviar
    this.accessToken = null;
    await this.authenticate();
    
    if (!this.authenticated || !this.accessToken) {
      throw new Error('No autenticado con RingCentral');
    }
    
    try {
      console.log(`📤 Enviando SMS a ${phone}`);
      
      // Intentar detectar el número automáticamente
      let phoneNumber = await this.detectPhoneNumber();
      
      if (!phoneNumber) {
        throw new Error('No se pudo detectar un número válido para enviar SMS. Por favor configura RINGCENTRAL_PHONE_NUMBER en la página de configuración o sincroniza mensajes entrantes primero.');
      }
      
      console.log(`   📱 Usando número: ${phoneNumber}`);
      
      const requestBody = {
        from: { phoneNumber: phoneNumber },
        to: [{ phoneNumber: phone }],
        text: message
      };

      console.log(`   📨 Enviando: FROM ${phoneNumber} TO ${phone}`);

      const response = await fetch(`${RINGCENTRAL_SERVER}${RINGCENTRAL_API_ENDPOINTS.SMS}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.accessToken}`
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`   ❌ Error response: ${errorText}`);
        throw new Error(`API Error: ${response.status} - ${errorText}`);
      }
      
      const data = await response.json();
      
      console.log(`✓ SMS enviado exitosamente a ${phone}`);
      
      return {
        id: data.id?.toString() || '',
        status: 'sent',
        to: phone,
        from: data.from?.phoneNumber || phoneNumber,
        message,
        messageStatus: data.messageStatus
      };
    } catch (error: any) {
      console.error('❌ Error enviando SMS:', error);
      return {
        id: '',
        status: 'failed',
        to: phone,
        from: process.env.RINGCENTRAL_PHONE_NUMBER || '',
        message,
        error: error.message || 'Error desconocido'
      };
    }
  }

  private async compressImage(imageBuffer: Buffer, fileName: string): Promise<Buffer> {
    const maxSizeBytes = 1.5 * 1024 * 1024; // 1.5 MB
    
    // Si la imagen ya es lo suficientemente pequeña, devolverla sin cambios
    if (imageBuffer.length <= maxSizeBytes) {
      console.log(`   ✓ Imagen dentro del límite (${(imageBuffer.length / 1024).toFixed(2)} KB)`);
      return imageBuffer;
    }

    console.log(`   🔄 Comprimiendo imagen desde ${(imageBuffer.length / 1024 / 1024).toFixed(2)} MB...`);

    let quality = 85; // Calidad inicial
    let compressedBuffer: Buffer;
    let attempts = 0;
    const maxAttempts = 6;

    try {
      // Obtener información de la imagen UNA VEZ
      const metadata = await sharp(imageBuffer).metadata();
      let targetWidth = metadata.width || 1920;

      // Calcular ancho objetivo basado en el tamaño del archivo
      if (imageBuffer.length > 5 * 1024 * 1024) {
        targetWidth = 1280; // Para imágenes muy grandes, reducir más
      } else if (imageBuffer.length > 3 * 1024 * 1024) {
        targetWidth = 1600;
      } else if (targetWidth && targetWidth > 1920) {
        targetWidth = 1920;
      }

      console.log(`   📐 Dimensiones originales: ${metadata.width}x${metadata.height}`);
      console.log(`   📐 Ancho objetivo: ${targetWidth}px`);

      while (attempts < maxAttempts) {
        attempts++;
        
        let sharpInstance = sharp(imageBuffer);

        // Redimensionar si es necesario
        if (metadata.width && metadata.width > targetWidth) {
          sharpInstance = sharpInstance.resize(targetWidth, null, { 
            withoutEnlargement: true,
            fit: 'inside' 
          });
        }

        // Comprimir según el formato (siempre convertir a JPEG para mejor compresión)
        compressedBuffer = await sharpInstance
          .jpeg({ quality, progressive: true })
          .toBuffer();

        const sizeKB = (compressedBuffer.length / 1024).toFixed(2);
        console.log(`   🔄 Intento ${attempts}: ${sizeKB} KB (calidad: ${quality}%, ancho: ${targetWidth}px)`);

        // Si está dentro del límite, retornar
        if (compressedBuffer.length <= maxSizeBytes) {
          console.log(`   ✓ Imagen comprimida exitosamente: ${sizeKB} KB`);
          return compressedBuffer;
        }

        // Estrategia de reducción progresiva
        if (attempts < 3) {
          // Primeros intentos: reducir calidad
          quality -= 15;
        } else if (attempts < 5) {
          // Siguientes intentos: reducir calidad y dimensiones
          quality -= 10;
          targetWidth = Math.floor(targetWidth * 0.85);
        } else {
          // Último intento: reducción agresiva
          quality = 40;
          targetWidth = Math.floor(targetWidth * 0.7);
        }

        // Límites mínimos
        if (quality < 35) quality = 35;
        if (targetWidth < 640) targetWidth = 640;
      }

      // Si llegamos aquí, no se pudo comprimir suficientemente
      const finalSizeMB = (compressedBuffer!.length / 1024 / 1024).toFixed(2);
      console.warn(`   ⚠️ Imagen aún grande después de ${attempts} intentos: ${finalSizeMB} MB`);
      console.warn(`   ⚠️ Límite: 1.5 MB. Enviando de todos modos...`);
      
      return compressedBuffer!;

    } catch (error: any) {
      console.error(`   ⚠️ Error crítico comprimiendo imagen:`, error.message);
      // Si falla todo, retornar el buffer original (aunque sea grande)
      return imageBuffer;
    }
  }

  async sendMMS(phone: string, message: string, imageBuffer: Buffer, fileName: string): Promise<SMSResult> {
    // Forzar renovación de token antes de enviar
    this.accessToken = null;
    await this.authenticate();
    
    if (!this.authenticated || !this.accessToken) {
      throw new Error('No autenticado con RingCentral');
    }
    
    try {
      console.log(`📤 Enviando MMS a ${phone} con imagen ${fileName}`);
      console.log(`   📊 Tamaño de imagen original: ${(imageBuffer.length / 1024).toFixed(2)} KB`);
      
      // Comprimir la imagen si es necesario
      const compressedImageBuffer = await this.compressImage(imageBuffer, fileName);
      
      // Validar tamaño final (por si acaso)
      const maxSizeBytes = 1.5 * 1024 * 1024; // 1.5 MB
      if (compressedImageBuffer.length > maxSizeBytes) {
        throw new Error(`Imagen demasiado grande incluso después de comprimir: ${(compressedImageBuffer.length / 1024 / 1024).toFixed(2)} MB. Máximo permitido: 1.5 MB`);
      }
      
      // Intentar detectar el número automáticamente
      let phoneNumber = await this.detectPhoneNumber();
      
      if (!phoneNumber) {
        throw new Error('No se pudo detectar un número válido para enviar MMS. Por favor configura RINGCENTRAL_PHONE_NUMBER en la página de configuración o sincroniza mensajes entrantes primero.');
      }
      
      console.log(`   📱 Usando número: ${phoneNumber}`);

      // Create multipart form data manually
      const boundary = `----FormBoundary${Date.now()}${Math.random()}`;
      const parts: Buffer[] = [];

      const jsonBody = {
        from: { phoneNumber: phoneNumber },
        to: [{ phoneNumber: phone }],
        text: message
      };
      
      console.log(`   📨 Enviando MMS: FROM ${phoneNumber} TO ${phone}`);

      // Add JSON body part
      parts.push(Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="json"; filename="request.json"\r\n` +
        `Content-Type: application/json\r\n\r\n` +
        `${JSON.stringify(jsonBody)}\r\n`
      ));

      // Add image part
      const contentType = this.getImageContentType(fileName);
      console.log(`   🖼️ Content-Type: ${contentType}`);
      
      parts.push(Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="attachment"; filename="${fileName}"\r\n` +
        `Content-Type: ${contentType}\r\n\r\n`
      ));
      parts.push(compressedImageBuffer);
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

      const body = Buffer.concat(parts);
      console.log(`   📦 Tamaño total del payload: ${(body.length / 1024).toFixed(2)} KB`);

      const response = await fetch(`${RINGCENTRAL_SERVER}${RINGCENTRAL_API_ENDPOINTS.SMS}`, {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Authorization': `Bearer ${this.accessToken}`
        },
        body
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`   ❌ Error response: ${errorText}`);
        throw new Error(`API Error: ${response.status} - ${errorText}`);
      }
      
      const data = await response.json();
      
      console.log(`✓ MMS enviado exitosamente a ${phone}`);
      
      return {
        id: data.id?.toString() || '',
        status: 'sent',
        to: phone,
        from: data.from?.phoneNumber || phoneNumber,
        message,
        messageStatus: data.messageStatus
      };
    } catch (error: any) {
      console.error('❌ Error enviando MMS:', error);
      console.error('   📝 Detalles del error:', {
        name: error.name,
        message: error.message,
        stack: error.stack?.split('\n').slice(0, 3)
      });
      return {
        id: '',
        status: 'failed',
        to: phone,
        from: process.env.RINGCENTRAL_PHONE_NUMBER || '',
        message,
        error: error.message || 'Error desconocido'
      };
    }
  }

  async addToQueue(contactId: string, message: string, type: 'sms' | 'mms' = 'sms', imageUrl?: string, campaignId?: string): Promise<void> {
    try {
      console.log(`➕ Agregando a cola persistente: contactId=${contactId}, type=${type}, imageUrl=${imageUrl ? 'SÍ' : 'NO'}`);
      
      // Guardar en la base de datos en lugar de cola en memoria
      await this.prisma.queuedMessage.create({
        data: {
          contactId,
          campaignId,
          content: message,
          type,
          imageUrl,
          status: 'pending',
          retryCount: 0,
          maxRetries: 3,
          priority: 0,
          scheduledFor: new Date()
        }
      });
      
      console.log(`✅ Mensaje agregado a cola persistente`);
    } catch (error: any) {
      console.error('❌ Error agregando mensaje a cola:', error);
      throw error;
    }
  }

  // ============ NUEVO: AGREGAR MENSAJES EN LOTES (OPTIMIZADO PARA MEMORIA) ============
  async addBatchToQueue(
    messages: Array<{ contactId: string; content: string; type: 'sms' | 'mms'; imageUrl?: string; }>,
    campaignId?: string,
    batchSize: number = 500
  ): Promise<number> {
    let totalInserted = 0;
    console.log(`📦 Iniciando inserción por lotes: ${messages.length} mensajes, lotes de ${batchSize}`);
    
    try {
      // Procesar en lotes para optimizar memoria
      for (let i = 0; i < messages.length; i += batchSize) {
        const batch = messages.slice(i, i + batchSize);
        
        // Preparar datos para inserción masiva
        const data = batch.map(msg => ({
          contactId: msg.contactId,
          campaignId,
          content: msg.content,
          type: msg.type,
          imageUrl: msg.imageUrl,
          status: 'pending',
          retryCount: 0,
          maxRetries: 3,
          priority: 0,
          scheduledFor: new Date()
        }));
        
        // Insertar lote
        const result = await this.prisma.queuedMessage.createMany({
          data,
          skipDuplicates: true
        });
        
        totalInserted += result.count;
        console.log(`   ✅ Lote ${Math.floor(i / batchSize) + 1}/${Math.ceil(messages.length / batchSize)}: ${result.count} mensajes insertados`);
        
        // Liberar memoria después de cada lote
        if (global.gc) {
          global.gc();
        }
        
        // Pequeña pausa para no sobrecargar la base de datos
        if (i + batchSize < messages.length) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      
      console.log(`✅ Total insertado: ${totalInserted} mensajes`);
      return totalInserted;
      
    } catch (error: any) {
      console.error('❌ Error en inserción por lotes:', error);
      throw error;
    }
  }

  // ============ NUEVO SISTEMA DE COLA ROBUSTO 24/7 ============
  
  startWorker(): void {
    // ❌ WORKER INTERNO DESACTIVADO - Se usa worker.js independiente con PM2
    console.log('🔧 RingCentralService inicializado (worker independiente con PM2)');
    return;
  }
  
  private setupWatchdog(): void {
    // ❌ WATCHDOG DESACTIVADO - Se usa watchdog en worker.js independiente
    return;
  }

  private setupWatchdog_DISABLED(): void {
    // Limpiar watchdog anterior si existe
    if (this.watchdogInterval) {
      clearInterval(this.watchdogInterval);
    }
    
    // Watchdog ultra-agresivo cada 20 segundos
    this.watchdogInterval = setInterval(async () => {
      try {
        // Verificar si el worker está marcado como running
        if (!this.workerRunning) {
          console.warn('🐕 Watchdog: Worker marcado como DETENIDO - Reiniciando automáticamente...');
          this.startWorker();
          return;
        }
        
        // Si está pausado, no hacer nada
        if (this.workerPaused) {
          return;
        }
        
        // 1. Limpiar mensajes atascados en "processing" por más de 90 segundos (1.5 min)
        const ninetySecondsAgo = new Date(Date.now() - 90 * 1000);
        const stuckMessages = await this.prisma.queuedMessage.updateMany({
          where: {
            status: 'processing',
            lastAttempt: { lt: ninetySecondsAgo }
          },
          data: {
            status: 'pending',
            retryCount: 0
          }
        });
        
        if (stuckMessages.count > 0) {
          console.warn(`🐕 Watchdog: Reseteados ${stuckMessages.count} mensajes atascados en processing (> 90 segundos)`);
          console.warn(`   🔄 Auto-recuperación activada - mensajes devueltos a la cola`);
        }
        
        // 2. Verificar si hay mensajes pendientes
        const pendingCount = await this.prisma.queuedMessage.count({
          where: {
            status: 'pending',
            scheduledFor: { lte: new Date() }
          }
        });
        
        if (pendingCount === 0) {
          // No hay mensajes pendientes, todo bien
          return;
        }
        
        // 3. Hay mensajes pendientes - verificar si el worker está congelado
        const timeSinceLastProcess = this.lastProcessedAt 
          ? Date.now() - this.lastProcessedAt.getTime()
          : 0;
        
        // ⚠️ CRÍTICO: Si han pasado más de 45 segundos sin procesar y hay mensajes pendientes, reiniciar AGRESIVAMENTE
        if (timeSinceLastProcess > 45 * 1000) {
          console.error('🚨 WATCHDOG ALERTA CRÍTICA: Worker CONGELADO detectado');
          console.error(`   ⏱️ Tiempo sin actividad: ${timeSinceLastProcess / 1000}s`);
          console.error(`   📊 Mensajes esperando: ${pendingCount}`);
          console.error(`   🔄 Ejecutando REINICIO FORZOSO...`);
          
          // Forzar reinicio completo y agresivo
          this.workerRunning = false;
          if (this.workerInterval) {
            clearTimeout(this.workerInterval);
            this.workerInterval = null;
          }
          
          // Esperar 1 segundo y reiniciar
          await new Promise(resolve => setTimeout(resolve, 1000));
          console.error('   ♻️ Reiniciando worker...');
          this.startWorker();
          console.error('   ✅ Worker reiniciado por watchdog');
        } else if (timeSinceLastProcess > 30 * 1000 && pendingCount > 0) {
          // Advertencia temprana (sin reiniciar aún)
          console.warn(`⚠️ Watchdog: Worker lento - ${timeSinceLastProcess / 1000}s sin procesar (${pendingCount} pendientes)`);
        }
      } catch (error) {
        console.error('🐕 Watchdog: Error en monitoreo:', error);
        // Si el watchdog falla, intentar reiniciar el worker como medida de seguridad
        try {
          console.error('   🔄 Watchdog falló - Intentando reinicio de seguridad...');
          this.workerRunning = false;
          await new Promise(resolve => setTimeout(resolve, 1000));
          this.startWorker();
        } catch (restartError) {
          console.error('   ❌ Error crítico en reinicio de seguridad:', restartError);
        }
      }
    }, 20 * 1000); // Cada 20 segundos (más frecuente = detección más rápida)
  }
  
  private setupHealthCheck(): void {
    // ❌ HEALTH CHECK DESACTIVADO - Se usa worker.js independiente
    return;
  }

  private setupHealthCheck_DISABLED(): void {
    // Limpiar health check anterior si existe
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    
    this.healthCheckInterval = setInterval(async () => {
      try {
        const timeSinceLastProcess = this.lastProcessedAt 
          ? Math.floor((Date.now() - this.lastProcessedAt.getTime()) / 1000)
          : 0;
        
        // Obtener estadísticas de la cola
        const stats = await this.prisma.queuedMessage.groupBy({
          by: ['status'],
          _count: true
        });
        
        const statusCounts = stats.reduce((acc, stat) => {
          acc[stat.status] = stat._count;
          return acc;
        }, {} as Record<string, number>);
        
        if (this.workerRunning && !this.workerPaused) {
          console.log('💓 ========== HEALTH CHECK ==========');
          console.log(`   🟢 Estado: ACTIVO Y PROCESANDO`);
          console.log(`   ⏱️ Último mensaje: hace ${timeSinceLastProcess}s`);
          console.log(`   📊 Cola: ${statusCounts.pending || 0} pendientes, ${statusCounts.processing || 0} procesando, ${statusCounts.completed || 0} completados`);
          console.log(`   🐕 Watchdog: ACTIVO (monitoreo cada 20s)`);
          console.log(`   🔄 Rate: 10 MMS/min (6s entre mensajes)`);
          console.log('💓 ===================================');
          
          // Alerta si hay muchos mensajes pendientes y poca actividad
          if (statusCounts.pending > 100 && timeSinceLastProcess > 30) {
            console.warn(`⚠️ ALERTA: ${statusCounts.pending} mensajes pendientes pero sin actividad reciente (${timeSinceLastProcess}s)`);
          }
        } else if (this.workerRunning && this.workerPaused) {
          console.log('💓 Health check: Worker activo pero PAUSADO');
          console.log(`   📊 Cola: ${statusCounts.pending || 0} mensajes esperando`);
        } else {
          console.warn('⚠️ ========== HEALTH CHECK ==========');
          console.warn('   🔴 Estado: WORKER INACTIVO');
          console.warn(`   📊 Cola: ${statusCounts.pending || 0} mensajes sin procesar`);
          console.warn('⚠️ ===================================');
        }
      } catch (error) {
        console.error('❌ Error en health check:', error);
      }
    }, 2 * 60 * 1000); // Cada 2 minutos
  }

  stopWorker(): void {
    this.workerRunning = false;
    
    // Limpiar todos los timers
    if (this.workerInterval) {
      clearTimeout(this.workerInterval);
      this.workerInterval = null;
    }
    if (this.watchdogInterval) {
      clearInterval(this.watchdogInterval);
      this.watchdogInterval = null;
    }
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    
    console.log('🛑 Worker detenido (incluye watchdog y health check)');
  }

  pauseWorker(): void {
    this.workerPaused = true;
    console.log('⏸️ Worker pausado');
  }

  resumeWorker(): void {
    this.workerPaused = false;
    console.log('▶️ Worker reanudado');
    
    // Reanudar el procesamiento inmediatamente
    if (this.workerRunning) {
      this.processNextMessage();
    }
  }

  private async processNextMessage(): Promise<void> {
    // ❌ PROCESAMIENTO INTERNO DESACTIVADO - Se usa worker.js independiente
    return;
  }
  
  private async processNextMessageInternal(): Promise<void> {
    // Si el worker fue detenido, no continuar
    if (!this.workerRunning) {
      console.log('🛑 Worker detenido - no procesando');
      return;
    }
    
    // Si está pausado, esperar y reintentar
    if (this.workerPaused) {
      console.log('⏸️  Worker pausado - esperando...');
      this.workerInterval = setTimeout(() => this.processNextMessage(), 5000);
      return;
    }
    
    let queuedMessage: any = null;
    
    try {
      console.log('🔍 Buscando mensajes pendientes...');
      
      // Obtener el siguiente mensaje pendiente (ordenado por prioridad y fecha)
      // IMPORTANTE: Solo procesar mensajes de campañas activas (sending) o sin campaña
      queuedMessage = await this.prisma.queuedMessage.findFirst({
        where: {
          status: 'pending',
          scheduledFor: {
            lte: new Date() // Solo mensajes programados para ahora o antes
          },
          OR: [
            { campaignId: null }, // Mensajes sin campaña (envíos directos)
            {
              campaign: {
                status: 'sending' // Solo campañas activas
              }
            }
          ]
        },
        orderBy: [
          { priority: 'desc' }, // Mayor prioridad primero
          { scheduledFor: 'asc' } // Más antiguos primero
        ],
        include: {
          campaign: true // Incluir datos de la campaña si existe
        }
      });
      
      if (!queuedMessage) {
        console.log('⚠️  No se encontraron mensajes pendientes que cumplan las condiciones');
        // No hay mensajes pendientes, verificar de nuevo en 5 segundos
        this.workerInterval = setTimeout(() => this.processNextMessage(), 5000);
        return;
      }
      
      console.log('✅ Mensaje encontrado - iniciando procesamiento...');
      
      // Marcar como procesando
      await this.prisma.queuedMessage.update({
        where: { id: queuedMessage.id },
        data: { 
          status: 'processing',
          lastAttempt: new Date()
        }
      });
      
      console.log(`\n🔄 Procesando mensaje de cola:`, {
        id: queuedMessage.id,
        contactId: queuedMessage.contactId,
        type: queuedMessage.type,
        imageUrl: queuedMessage.imageUrl,
        hasImage: !!queuedMessage.imageUrl,
        retryCount: queuedMessage.retryCount,
        campaign: queuedMessage.campaign?.name || 'N/A'
      });
      
      // Obtener información del contacto
      const contact = await this.prisma.contact.findUnique({
        where: { id: queuedMessage.contactId }
      });
      
      if (!contact) {
        throw new Error('Contacto no encontrado');
      }
      
      let result: SMSResult;
      
      // Procesar según el tipo
      if (queuedMessage.type === 'mms' && queuedMessage.imageUrl) {
        console.log(`📱 Procesando MMS con imagen para ${contact.phone}`);
        console.log(`   🔑 Image URL/Key: ${queuedMessage.imageUrl}`);
        
        try {
          // Descargar imagen de S3 con manejo de errores mejorado
          console.log(`   📥 [1/3] Descargando imagen desde S3...`);
          const { downloadFileAsBuffer } = await import('@/lib/s3');
          
          const imageBuffer = await downloadFileAsBuffer(queuedMessage.imageUrl);
          console.log(`   ✅ [2/3] Imagen descargada: ${(imageBuffer.length / 1024).toFixed(2)} KB`);
          
          const fileName = queuedMessage.imageUrl.split('/').pop() || 'image.jpg';
          
          console.log(`   📤 [3/3] Enviando MMS a RingCentral...`);
          result = await this.sendMMS(contact.phone, queuedMessage.content, imageBuffer, fileName);
          console.log(`   ✅ MMS procesado exitosamente`);
        } catch (imageError: any) {
          console.error('❌ Error procesando MMS:', imageError);
          console.error('   Tipo de error:', imageError.constructor.name);
          console.error('   Mensaje:', imageError.message);
          console.error('   Stack:', imageError.stack?.substring(0, 200));
          console.log('   📨 Fallback: Enviando solo texto como SMS...');
          
          try {
            // Fallback: enviar como SMS simple
            result = await this.sendSMS(contact.phone, queuedMessage.content);
            // Agregar nota en el resultado sobre la imagen fallida
            result.error = `Imagen no disponible: ${imageError.message}. Mensaje enviado como SMS.`;
            console.log('   ✅ Fallback exitoso - SMS enviado');
          } catch (fallbackError: any) {
            console.error('   ❌ Fallback también falló:', fallbackError.message);
            // Si incluso el fallback falla, retornar error
            result = {
              id: '',
              status: 'failed',
              to: contact.phone,
              from: process.env.RINGCENTRAL_PHONE_NUMBER || '',
              message: queuedMessage.content,
              error: `MMS falló: ${imageError.message}. SMS fallback también falló: ${fallbackError.message}`
            };
          }
        }
      } else {
        console.log(`📱 Enviando SMS a ${contact.phone}`);
        result = await this.sendSMS(contact.phone, queuedMessage.content);
      }
      
      // Guardar el resultado
      if (result.status === 'sent') {
        // Actualizar timestamp de actividad (mensaje enviado exitosamente)
        this.lastProcessedAt = new Date();
        
        // Éxito: marcar como completado
        await this.prisma.queuedMessage.update({
          where: { id: queuedMessage.id },
          data: {
            status: 'completed',
            processedAt: new Date()
          }
        });
        
        // Guardar el mensaje enviado
        await this.prisma.message.create({
          data: {
            contactId: contact.id,
            campaignId: queuedMessage.campaignId,
            campaignSequence: queuedMessage.campaignSequence,
            content: queuedMessage.content,
            imageUrl: queuedMessage.imageUrl,
            status: result.status,
            ringcentralId: result.id,
            type: queuedMessage.type,
            errorMessage: result.error
          }
        });
        
        // Si el mensaje pertenece a una campaña, actualizar el contador
        if (queuedMessage.campaignId) {
          await this.prisma.campaign.update({
            where: { id: queuedMessage.campaignId },
            data: {
              sentMessages: { increment: 1 }
            }
          });
          
          // Verificar si la campaña se completó
          const campaign = await this.prisma.campaign.findUnique({
            where: { id: queuedMessage.campaignId },
            include: {
              _count: {
                select: {
                  queuedMessages: {
                    where: { status: 'pending' }
                  }
                }
              }
            }
          });
          
          // Si no hay más mensajes pendientes, marcar campaña como completada
          if (campaign && campaign._count.queuedMessages === 0) {
            await this.prisma.campaign.update({
              where: { id: queuedMessage.campaignId },
              data: {
                status: 'completed',
                completedAt: new Date()
              }
            });
            console.log(`🎉 Campaña ${campaign.name} completada`);
          }
        }
        
        console.log(`✅ Mensaje enviado exitosamente`);
        
      } else {
        // Falló: determinar si reintentar
        const shouldRetry = queuedMessage.retryCount < queuedMessage.maxRetries;
        
        if (shouldRetry) {
          // Calcular delay exponencial: 2^retry * 60 segundos
          const delayMinutes = Math.pow(2, queuedMessage.retryCount) * 1;
          const nextAttempt = new Date(Date.now() + delayMinutes * 60 * 1000);
          
          await this.prisma.queuedMessage.update({
            where: { id: queuedMessage.id },
            data: {
              status: 'pending', // Volver a pending para reintento
              retryCount: queuedMessage.retryCount + 1,
              errorMessage: result.error || 'Error desconocido',
              scheduledFor: nextAttempt
            }
          });
          
          console.log(`⚠️ Error, reintentando en ${delayMinutes} minuto(s). Intento ${queuedMessage.retryCount + 1}/${queuedMessage.maxRetries}`);
          
        } else {
          // Sin más reintentos: marcar como fallido permanentemente
          await this.prisma.queuedMessage.update({
            where: { id: queuedMessage.id },
            data: {
              status: 'failed',
              errorMessage: result.error || 'Error desconocido',
              processedAt: new Date()
            }
          });
          
          // Guardar mensaje fallido
          await this.prisma.message.create({
            data: {
              contactId: contact.id,
              campaignId: queuedMessage.campaignId,
              campaignSequence: queuedMessage.campaignSequence,
              content: queuedMessage.content,
              imageUrl: queuedMessage.imageUrl,
              status: 'failed',
              type: queuedMessage.type,
              errorMessage: result.error
            }
          });
          
          // Si el mensaje pertenece a una campaña, actualizar el contador de fallidos
          if (queuedMessage.campaignId) {
            await this.prisma.campaign.update({
              where: { id: queuedMessage.campaignId },
              data: {
                failedMessages: { increment: 1 }
              }
            });
            
            // Verificar si la campaña se completó (incluso con fallos)
            const campaign = await this.prisma.campaign.findUnique({
              where: { id: queuedMessage.campaignId },
              include: {
                _count: {
                  select: {
                    queuedMessages: {
                      where: { status: 'pending' }
                    }
                  }
                }
              }
            });
            
            // Si no hay más mensajes pendientes, marcar campaña como completada
            if (campaign && campaign._count.queuedMessages === 0) {
              await this.prisma.campaign.update({
                where: { id: queuedMessage.campaignId },
                data: {
                  status: 'completed',
                  completedAt: new Date()
                }
              });
              console.log(`🎉 Campaña ${campaign.name} completada (con algunos fallos)`);
            }
          }
          
          console.log(`❌ Mensaje fallido permanentemente después de ${queuedMessage.retryCount} reintentos`);
        }
      }
      
    } catch (error: any) {
      console.error('💥 Error crítico en worker:', error);
      console.error('   Stack trace:', error.stack);
      
      // Si hubo un mensaje en proceso, marcarlo como pendiente de nuevo (no perderlo)
      if (queuedMessage) {
        try {
          const shouldRetry = queuedMessage.retryCount < queuedMessage.maxRetries;
          
          if (shouldRetry) {
            // Reintentar después de 5 minutos
            const nextAttempt = new Date(Date.now() + 5 * 60 * 1000);
            
            await this.prisma.queuedMessage.update({
              where: { id: queuedMessage.id },
              data: {
                status: 'pending',
                retryCount: queuedMessage.retryCount + 1,
                errorMessage: `Error crítico: ${error.message || 'Desconocido'}`,
                scheduledFor: nextAttempt
              }
            });
            
            console.log(`   🔄 Mensaje marcado para reintento en 5 minutos`);
          } else {
            // Sin más reintentos
            await this.prisma.queuedMessage.update({
              where: { id: queuedMessage.id },
              data: {
                status: 'failed',
                errorMessage: `Error crítico después de ${queuedMessage.retryCount} reintentos: ${error.message || 'Desconocido'}`,
                processedAt: new Date()
              }
            });
            
            console.log(`   ❌ Mensaje marcado como fallido permanentemente`);
          }
        } catch (updateError) {
          console.error('❌ Error actualizando mensaje después de error crítico:', updateError);
          console.error('   ⚠️ ATENCIÓN: Es posible que se haya perdido el mensaje:', queuedMessage.id);
        }
      }
      
      // IMPORTANTE: No detener el worker, continuar con el siguiente mensaje
      console.log('   ♻️ Worker continuará procesando mensajes...');
    }
    
    // ============ GESTIÓN AGRESIVA DE MEMORIA ============
    // Liberar memoria después de procesar el mensaje
    try {
      if (global.gc) {
        global.gc();
        console.log('   🗑️ Memoria liberada (GC ejecutado)');
      }
    } catch (gcError) {
      // Ignorar errores de GC
    }
    
    // Esperar el delay configurado antes del siguiente mensaje (rate limiting)
    console.log(`⏱️ Esperando ${this.delayBetweenRequests / 1000} segundos antes del siguiente mensaje...`);
    
    // IMPORTANTE: Usar setTimeout en lugar de setInterval para evitar acumulación de callbacks
    this.workerInterval = setTimeout(() => {
      // Auto-recuperación: Si por alguna razón el worker se detiene, reiniciar
      if (!this.workerRunning) {
        console.warn('⚠️ Worker se detuvo inesperadamente - Reiniciando...');
        this.workerRunning = true;
      }
      
      this.processNextMessage();
    }, this.delayBetweenRequests);
  }

  private getImageContentType(fileName: string): string {
    const ext = fileName.toLowerCase().split('.').pop();
    switch (ext) {
      case 'jpg':
      case 'jpeg':
        return 'image/jpeg';
      case 'png':
        return 'image/png';
      case 'gif':
        return 'image/gif';
      case 'bmp':
        return 'image/bmp';
      default:
        return 'application/octet-stream';
    }
  }

  // Métodos de compatibilidad con el API anterior
  pauseQueue() {
    this.pauseWorker();
  }

  resumeQueue() {
    this.resumeWorker();
  }

  async clearQueue() {
    // Eliminar todos los mensajes pendientes de la base de datos
    const result = await this.prisma.queuedMessage.deleteMany({
      where: {
        status: 'pending'
      }
    });
    
    console.log(`🗑️ Cola limpiada, ${result.count} mensajes eliminados`);
    return result.count;
  }

  async getQueueStatus() {
    const [pending, processing, completed, failed] = await Promise.all([
      this.prisma.queuedMessage.count({ where: { status: 'pending' } }),
      this.prisma.queuedMessage.count({ where: { status: 'processing' } }),
      this.prisma.queuedMessage.count({ where: { status: 'completed' } }),
      this.prisma.queuedMessage.count({ where: { status: 'failed' } })
    ]);
    
    // Obtener tiempo estimado hasta completar (basado en pending * delay)
    const estimatedMinutes = Math.ceil((pending * this.delayBetweenRequests) / (60 * 1000));
    
    // Calcular tiempo desde el último procesamiento
    const timeSinceLastProcess = this.lastProcessedAt 
      ? Math.floor((Date.now() - this.lastProcessedAt.getTime()) / 1000)
      : null;
    
    return {
      workerRunning: this.workerRunning,
      workerPaused: this.workerPaused,
      pending,
      processing,
      completed,
      failed,
      total: pending + processing + completed + failed,
      delayBetweenRequests: this.delayBetweenRequests,
      estimatedCompletionMinutes: estimatedMinutes,
      lastProcessedSecondsAgo: timeSinceLastProcess,
      watchdogActive: this.watchdogInterval !== null
    };
  }
}

// Singleton instance
let ringCentralService: RingCentralService | null = null;

export function getRingCentralService(): RingCentralService {
  if (!ringCentralService) {
    ringCentralService = new RingCentralService();
  }
  return ringCentralService;
}
