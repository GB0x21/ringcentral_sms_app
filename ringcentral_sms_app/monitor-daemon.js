
/**
 * =============================================================================
 * MONITOR DAEMON - Auto-reinicio de Worker 24/7
 * =============================================================================
 * Este daemon se ejecuta como un proceso PM2 separado que monitorea 
 * constantemente el worker principal y lo reinicia automáticamente si se detiene
 * =============================================================================
 */

const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// Configuración
const CONFIG = {
  CHECK_INTERVAL: 600000, // ✅ Verificar cada 10 minutos (600 segundos) - Intervalo optimizado
  HEALTH_CHECK_INTERVAL: 600000, // ✅ Verificar salud del worker cada 10 minutos
  LOG_FILE: path.join(__dirname, 'monitor-24-7.log'),
  STATE_FILE: path.join(__dirname, 'monitor-state.json'),
  REPORTS_DIR: path.join(__dirname, 'monitor-reports'),
  MAX_LOG_LINES: 2000,
  WORKER_DIR: __dirname,
  WORKER_NAME: 'ringcentral-worker',
  MAX_RESTART_ATTEMPTS: 5, // ✅ Más intentos antes de alertar
  STUCK_MESSAGE_THRESHOLD: 120000 // ✅ 2 minutos para considerar mensaje atascado
};

// Estado persistente del monitor
let monitorState = {
  startTime: new Date().toISOString(),
  totalChecks: 0,
  totalRestarts: 0,
  lastRestartTime: null,
  lastHealthyTime: new Date().toISOString(),
  consecutiveFailures: 0,
  dailyStats: {
    date: new Date().toISOString().split('T')[0],
    checks: 0,
    restarts: 0,
    failures: 0
  }
};

/**
 * Función de logging con timestamp
 */
function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const logMessage = `[${timestamp}] [${level}] ${message}\n`;
  
  // Escribir a archivo
  fs.appendFileSync(CONFIG.LOG_FILE, logMessage);
  
  // También mostrar en consola
  console.log(logMessage.trim());
}

/**
 * Guarda el estado del monitor
 */
function saveState() {
  try {
    fs.writeFileSync(CONFIG.STATE_FILE, JSON.stringify(monitorState, null, 2));
  } catch (error) {
    log(`Error al guardar estado: ${error.message}`, 'ERROR');
  }
}

/**
 * Carga el estado del monitor
 */
function loadState() {
  try {
    if (fs.existsSync(CONFIG.STATE_FILE)) {
      const data = fs.readFileSync(CONFIG.STATE_FILE, 'utf8');
      const saved = JSON.parse(data);
      
      // Verificar si es un nuevo día
      const today = new Date().toISOString().split('T')[0];
      if (saved.dailyStats.date !== today) {
        // Generar reporte del día anterior
        generateDailyReport(saved.dailyStats);
        // Resetear estadísticas diarias
        saved.dailyStats = {
          date: today,
          checks: 0,
          restarts: 0,
          failures: 0
        };
      }
      
      monitorState = saved;
      log(`Estado cargado: ${monitorState.totalChecks} checks, ${monitorState.totalRestarts} reinicios`, 'INFO');
    }
  } catch (error) {
    log(`Error al cargar estado: ${error.message}`, 'WARN');
  }
}

/**
 * Genera reporte diario
 */
function generateDailyReport(stats) {
  try {
    if (!fs.existsSync(CONFIG.REPORTS_DIR)) {
      fs.mkdirSync(CONFIG.REPORTS_DIR, { recursive: true });
    }
    
    const reportFile = path.join(CONFIG.REPORTS_DIR, `daily-${stats.date}.json`);
    fs.writeFileSync(reportFile, JSON.stringify({
      date: stats.date,
      checks: stats.checks,
      restarts: stats.restarts,
      failures: stats.failures,
      successRate: stats.checks > 0 ? ((stats.checks - stats.failures) / stats.checks * 100).toFixed(2) + '%' : '100%'
    }, null, 2));
    
    log(`Reporte diario generado: ${reportFile}`, 'INFO');
  } catch (error) {
    log(`Error al generar reporte diario: ${error.message}`, 'ERROR');
  }
}

/**
 * Limpia logs antiguos manteniendo solo las últimas N líneas
 */
function cleanupLogs() {
  try {
    if (fs.existsSync(CONFIG.LOG_FILE)) {
      const content = fs.readFileSync(CONFIG.LOG_FILE, 'utf8');
      const lines = content.split('\n');
      
      if (lines.length > CONFIG.MAX_LOG_LINES) {
        const newContent = lines.slice(-CONFIG.MAX_LOG_LINES).join('\n');
        fs.writeFileSync(CONFIG.LOG_FILE, newContent);
        log(`🧹 Logs limpiados (mantenidas últimas ${CONFIG.MAX_LOG_LINES} líneas)`);
      }
    }
  } catch (error) {
    console.error('Error al limpiar logs:', error);
  }
}

/**
 * Verifica si el worker está corriendo
 */
function checkWorkerStatus() {
  return new Promise((resolve) => {
    const cmd = 'export PATH=$PATH:/home/ubuntu/.npm-global/bin && pm2 jlist';
    
    exec(cmd, { cwd: CONFIG.WORKER_DIR }, (error, stdout, stderr) => {
      if (error) {
        log(`❌ Error al verificar estado del worker: ${error.message}`);
        resolve(false);
        return;
      }
      
      try {
        const processes = JSON.parse(stdout);
        const worker = processes.find(p => p.name === CONFIG.WORKER_NAME);
        
        if (worker && worker.pm2_env.status === 'online') {
          resolve(true);
        } else {
          resolve(false);
        }
      } catch (e) {
        log(`❌ Error al parsear estado de PM2: ${e.message}`);
        resolve(false);
      }
    });
  });
}

/**
 * ✅ NUEVA: Verifica la salud del worker (no solo que esté online)
 * Revisa si hay mensajes atascados en la base de datos
 */
async function checkWorkerHealth() {
  return new Promise((resolve) => {
    // Verificar usando un script Node.js simple con prisma/client
    const checkScriptPath = path.join(CONFIG.WORKER_DIR, 'check_queue.js');
    
    // Si no existe el script, crear uno simple
    if (!fs.existsSync(checkScriptPath)) {
      // Por ahora, solo retornar saludable si llegamos aquí
      resolve({ healthy: true, pending: 0, processing: 0, stuck: 0 });
      return;
    }
    
    exec(`cd ${CONFIG.WORKER_DIR} && node ${checkScriptPath}`, 
      { timeout: 10000 }, 
      (error, stdout, stderr) => {
        if (error) {
          // Si falla el check, asumir saludable para evitar reinicios innecesarios
          resolve({ healthy: true, pending: 0, processing: 0, stuck: 0 });
          return;
        }
        
        try {
          const data = JSON.parse(stdout.trim());
          const healthy = (data.stuck || 0) === 0; // Si hay mensajes atascados, no está saludable
          
          if (!healthy) {
            log(`⚠️  Worker NO SALUDABLE: ${data.stuck} mensajes atascados en processing`, 'WARN');
          }
          
          resolve({ healthy, ...data });
        } catch (e) {
          // Error al parsear, asumir saludable
          resolve({ healthy: true, pending: 0, processing: 0, stuck: 0 });
        }
      }
    );
  });
}

/**
 * Reinicia el worker
 */
function restartWorker(reason = 'Worker detenido') {
  return new Promise((resolve) => {
    log(`⚠️  ${reason.toUpperCase()} - Iniciando reinicio automático...`);
    
    const cmd = 'export PATH=$PATH:/home/ubuntu/.npm-global/bin && ./worker-control.sh restart';
    
    exec(cmd, { cwd: CONFIG.WORKER_DIR, timeout: 30000 }, (error, stdout, stderr) => {
      if (error) {
        log(`❌ ERROR: Falló el reinicio del worker - ${error.message}`);
        resolve(false);
        return;
      }
      
      log('✅ Worker reiniciado exitosamente por el monitor');
      
      // Verificar que realmente está corriendo
      setTimeout(async () => {
        const isRunning = await checkWorkerStatus();
        if (isRunning) {
          log('✅ Verificación OK - Worker online y procesando');
          resolve(true);
        } else {
          log('❌ ADVERTENCIA: Worker reiniciado pero verificación falló');
          resolve(false);
        }
      }, 5000); // Esperar 5s para verificación
    });
  });
}

/**
 * Ciclo principal de monitoreo
 */
async function monitorLoop() {
  try {
    // Actualizar contadores
    monitorState.totalChecks++;
    monitorState.dailyStats.checks++;
    
    // Verificar si el worker está corriendo
    const isRunning = await checkWorkerStatus();
    
    if (!isRunning) {
      // Worker detenido - REINICIAR INMEDIATAMENTE
      monitorState.consecutiveFailures++;
      monitorState.dailyStats.failures++;
      
      log(`🔴 WORKER DETENIDO - Reinicio automático #${monitorState.consecutiveFailures}`, 'WARN');
      
      const restarted = await restartWorker('Worker detenido');
      
      if (restarted) {
        monitorState.totalRestarts++;
        monitorState.dailyStats.restarts++;
        monitorState.lastRestartTime = new Date().toISOString();
        monitorState.consecutiveFailures = 0;
        monitorState.lastHealthyTime = new Date().toISOString();
        
        log(`✅ Worker reiniciado exitosamente (Total reinicios: ${monitorState.totalRestarts})`, 'INFO');
      } else {
        if (monitorState.consecutiveFailures >= CONFIG.MAX_RESTART_ATTEMPTS) {
          log(`🚨 ALERTA CRÍTICA: ${monitorState.consecutiveFailures} fallos consecutivos`, 'CRITICAL');
          log(`🚨 El worker no puede reiniciarse automáticamente - REQUIERE INTERVENCIÓN MANUAL`, 'CRITICAL');
          log(`🚨 Revisar: worker.error.log y /tmp/supervisor.log`, 'CRITICAL');
        }
      }
    } else {
      // Worker corriendo - Resetear contador de fallos consecutivos
      if (monitorState.consecutiveFailures > 0) {
        log(`✅ Worker recuperado después de ${monitorState.consecutiveFailures} fallos`, 'INFO');
        monitorState.consecutiveFailures = 0;
      }
      
      monitorState.lastHealthyTime = new Date().toISOString();
      
      // ✅ Verificar salud del worker en cada check (ahora cada 10 minutos)
      const health = await checkWorkerHealth();
      
      if (!health.healthy) {
        log(`⚠️  Worker online pero NO SALUDABLE - ${health.stuck} mensajes atascados`, 'WARN');
        
        const restarted = await restartWorker('Mensajes atascados detectados');
        if (restarted) {
          monitorState.totalRestarts++;
          monitorState.dailyStats.restarts++;
          monitorState.lastRestartTime = new Date().toISOString();
        }
      } else {
        // Log cada 6 checks (~60 minutos = 1 hora)
        if (monitorState.totalChecks % 6 === 0) {
          log(`✅ Sistema SALUDABLE - Pending: ${health.pending}, Processing: ${health.processing} (Checks: ${monitorState.totalChecks}, Reinicios hoy: ${monitorState.dailyStats.restarts})`, 'INFO');
        }
      }
    }
    
    // Guardar estado cada 3 checks (~30 minutos)
    if (monitorState.totalChecks % 3 === 0) {
      saveState();
    }
    
    // Limpiar logs cada 12 checks (~2 horas)
    if (monitorState.totalChecks % 12 === 0) {
      cleanupLogs();
    }
    
    // Generar reporte cada 12 horas (72 checks: 72 × 10min = 720min = 12h)
    if (monitorState.totalChecks % 72 === 0) {
      generateExecutionSummary();
    }
    
  } catch (error) {
    log(`❌ Error en ciclo de monitoreo: ${error.message}`, 'ERROR');
    monitorState.dailyStats.failures++;
  }
}

/**
 * Genera resumen de ejecución
 */
function generateExecutionSummary() {
  try {
    if (!fs.existsSync(CONFIG.REPORTS_DIR)) {
      fs.mkdirSync(CONFIG.REPORTS_DIR, { recursive: true });
    }
    
    const now = new Date();
    const timestamp = now.toISOString().replace(/:/g, '-').split('.')[0].replace('T', '-');
    const reportFile = path.join(CONFIG.REPORTS_DIR, `execution-summary-${timestamp.substring(0, 16)}.md`);
    
    const uptime = Math.floor((Date.now() - new Date(monitorState.startTime).getTime()) / 1000);
    const uptimeHours = Math.floor(uptime / 3600);
    const uptimeMinutes = Math.floor((uptime % 3600) / 60);
    
    const report = `# Resumen de Ejecución del Monitor 24/7

**Fecha:** ${now.toISOString()}
**Inicio del monitor:** ${monitorState.startTime}
**Tiempo activo:** ${uptimeHours}h ${uptimeMinutes}m

## Estadísticas Globales

- **Total de verificaciones:** ${monitorState.totalChecks}
- **Total de reinicios:** ${monitorState.totalRestarts}
- **Último reinicio:** ${monitorState.lastRestartTime || 'Nunca'}
- **Última verificación saludable:** ${monitorState.lastHealthyTime}
- **Fallos consecutivos actuales:** ${monitorState.consecutiveFailures}

## Estadísticas del Día (${monitorState.dailyStats.date})

- **Verificaciones:** ${monitorState.dailyStats.checks}
- **Reinicios:** ${monitorState.dailyStats.restarts}
- **Fallos:** ${monitorState.dailyStats.failures}
- **Tasa de éxito:** ${monitorState.dailyStats.checks > 0 ? ((monitorState.dailyStats.checks - monitorState.dailyStats.failures) / monitorState.dailyStats.checks * 100).toFixed(2) : 100}%

## Estado Actual

- **Worker:** ${monitorState.consecutiveFailures === 0 ? '✅ ONLINE' : '🔴 CON PROBLEMAS'}
- **Monitor:** ✅ ACTIVO
- **Auto-recuperación:** ${monitorState.consecutiveFailures < CONFIG.MAX_RESTART_ATTEMPTS ? '✅ FUNCIONAL' : '🚨 NECESITA INTERVENCIÓN'}

---
*Generado automáticamente por el Monitor 24/7*
`;
    
    fs.writeFileSync(reportFile, report);
    log(`📊 Resumen de ejecución generado: ${reportFile}`, 'INFO');
  } catch (error) {
    log(`Error al generar resumen: ${error.message}`, 'ERROR');
  }
}

/**
 * Inicialización
 */
function initialize() {
  // Cargar estado previo
  loadState();
  
  // Crear directorio de reportes si no existe
  if (!fs.existsSync(CONFIG.REPORTS_DIR)) {
    fs.mkdirSync(CONFIG.REPORTS_DIR, { recursive: true });
  }
  
  log('', 'INFO');
  log('='.repeat(80), 'INFO');
  log('🚀 MONITOR 24/7 INICIADO', 'INFO');
  log(`   • Intervalo de verificación: ${CONFIG.CHECK_INTERVAL / 1000}s`, 'INFO');
  log(`   • Worker monitoreado: ${CONFIG.WORKER_NAME}`, 'INFO');
  log(`   • Logs: ${CONFIG.LOG_FILE}`, 'INFO');
  log(`   • Estado: ${CONFIG.STATE_FILE}`, 'INFO');
  log(`   • Reportes: ${CONFIG.REPORTS_DIR}`, 'INFO');
  log(`   • Checks totales: ${monitorState.totalChecks}`, 'INFO');
  log(`   • Reinicios totales: ${monitorState.totalRestarts}`, 'INFO');
  log(`   • Reinicios hoy: ${monitorState.dailyStats.restarts}`, 'INFO');
  log('='.repeat(80), 'INFO');
  log('', 'INFO');
  
  // Ejecutar verificación inicial
  monitorLoop();
  
  // Configurar intervalo de monitoreo
  setInterval(monitorLoop, CONFIG.CHECK_INTERVAL);
}

// Manejar señales de terminación
process.on('SIGINT', () => {
  saveState();
  log('', 'INFO');
  log('🛑 Monitor Daemon detenido por SIGINT', 'INFO');
  log(`   • Total checks realizados: ${monitorState.totalChecks}`, 'INFO');
  log(`   • Total reinicios automáticos: ${monitorState.totalRestarts}`, 'INFO');
  log(`   • Reinicios hoy: ${monitorState.dailyStats.restarts}`, 'INFO');
  log('', 'INFO');
  process.exit(0);
});

process.on('SIGTERM', () => {
  saveState();
  log('', 'INFO');
  log('🛑 Monitor Daemon detenido por SIGTERM', 'INFO');
  log(`   • Total checks realizados: ${monitorState.totalChecks}`, 'INFO');
  log(`   • Total reinicios automáticos: ${monitorState.totalRestarts}`, 'INFO');
  log(`   • Reinicios hoy: ${monitorState.dailyStats.restarts}`, 'INFO');
  log('', 'INFO');
  process.exit(0);
});

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
  log(`❌ Excepción no capturada: ${error.message}`, 'ERROR');
  log(error.stack, 'ERROR');
  saveState();
});

process.on('unhandledRejection', (reason, promise) => {
  log(`❌ Promesa rechazada no manejada: ${reason}`, 'ERROR');
  saveState();
});

// Iniciar el monitor
initialize();
