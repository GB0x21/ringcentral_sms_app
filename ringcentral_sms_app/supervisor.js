#!/usr/bin/env node

/**
 * =============================================================================
 * SUPERVISOR - Sistema de Auto-Recuperación 24/7
 * =============================================================================
 * Este script monitorea el worker cada 2 minutos y ejecuta recuperación
 * automática si detecta que no está corriendo.
 * 
 * Características:
 * - Verificación cada 2 minutos (120 segundos)
 * - Recuperación automática con post-checkpoint.sh
 * - Logging detallado en supervisor.log
 * - Auto-reinicio en caso de errores
 * - Diseñado para ejecutarse en background 24/7
 * =============================================================================
 */

const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, 'supervisor.log');
const PM2_BIN = '/home/ubuntu/.npm-global/bin/pm2';
const RECOVERY_SCRIPT = path.join(__dirname, 'post-checkpoint.sh');
const CHECK_INTERVAL = 120000; // 2 minutos en milisegundos

// Función de logging con timestamp
function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] [${level}] ${message}\n`;
  
  // Escribir en archivo
  fs.appendFileSync(LOG_FILE, logLine);
  
  // También mostrar en consola
  console.log(logLine.trim());
}

// Función para verificar si el worker está corriendo
function checkWorker() {
  return new Promise((resolve) => {
    exec(`${PM2_BIN} jlist`, (error, stdout) => {
      if (error) {
        log(`Error al verificar PM2: ${error.message}`, 'ERROR');
        resolve(false);
        return;
      }
      
      try {
        const processes = JSON.parse(stdout);
        const worker = processes.find(p => p.name === 'ringcentral-worker');
        
        if (worker && worker.pm2_env && worker.pm2_env.status === 'online') {
          resolve(true);
        } else {
          resolve(false);
        }
      } catch (e) {
        log(`Error al parsear salida de PM2: ${e.message}`, 'ERROR');
        resolve(false);
      }
    });
  });
}

// Función para ejecutar recuperación
function executeRecovery() {
  return new Promise((resolve) => {
    log('=================================================================', 'WARN');
    log('⚠️  WORKER NO DETECTADO - Iniciando recuperación automática...', 'WARN');
    log('=================================================================', 'WARN');
    
    log(`🔄 Ejecutando: bash ${RECOVERY_SCRIPT}`);
    
    exec(`bash ${RECOVERY_SCRIPT}`, { cwd: __dirname, timeout: 60000 }, (error, stdout, stderr) => {
      if (error) {
        log(`❌ Error en recuperación: ${error.message}`, 'ERROR');
        if (stderr) log(`stderr: ${stderr}`, 'ERROR');
        resolve(false);
        return;
      }
      
      log('✅ Script de recuperación completado');
      
      // Log de salida del script (últimas 10 líneas)
      const lines = stdout.split('\n').filter(l => l.trim()).slice(-10);
      lines.forEach(line => log(`  ${line}`));
      
      // Esperar 5 segundos y verificar
      setTimeout(async () => {
        const isRunning = await checkWorker();
        
        if (isRunning) {
          log('✅ VERIFICADO: Worker está corriendo correctamente');
          log('=================================================================');
          resolve(true);
        } else {
          log('❌ ADVERTENCIA: Worker no se detectó después de la recuperación', 'WARN');
          log('   Se intentará nuevamente en la próxima verificación', 'WARN');
          log('=================================================================', 'WARN');
          resolve(false);
        }
      }, 5000);
    });
  });
}

// Función principal de monitoreo
async function monitorWorker() {
  log('🚀 Supervisor iniciado - Monitoreando worker cada 2 minutos');
  log(`   Log: ${LOG_FILE}`);
  log(`   PM2: ${PM2_BIN}`);
  log(`   Recovery: ${RECOVERY_SCRIPT}`);
  log('=================================================================');
  
  let consecutiveChecks = 0;
  
  // Loop infinito
  while (true) {
    try {
      consecutiveChecks++;
      
      const isRunning = await checkWorker();
      
      if (isRunning) {
        // Worker está corriendo - Log cada 10 verificaciones (20 minutos)
        if (consecutiveChecks % 10 === 0) {
          log(`✅ Sistema operativo - Worker activo (verificación #${consecutiveChecks})`);
        }
      } else {
        // Worker NO está corriendo - Ejecutar recuperación
        log(`⚠️  Worker NO detectado (verificación #${consecutiveChecks})`, 'WARN');
        await executeRecovery();
      }
      
    } catch (error) {
      log(`❌ Error en monitoreo: ${error.message}`, 'ERROR');
    }
    
    // Esperar 2 minutos antes de la próxima verificación
    await new Promise(resolve => setTimeout(resolve, CHECK_INTERVAL));
  }
}

// Manejo de señales para shutdown graceful
process.on('SIGINT', () => {
  log('🛑 Supervisor detenido por SIGINT');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('🛑 Supervisor detenido por SIGTERM');
  process.exit(0);
});

// Manejo de errores no capturados
process.on('uncaughtException', (error) => {
  log(`❌ Excepción no capturada: ${error.message}`, 'ERROR');
  log(`Stack: ${error.stack}`, 'ERROR');
  // No salir - continuar monitoreando
});

process.on('unhandledRejection', (reason) => {
  log(`❌ Promesa rechazada no manejada: ${reason}`, 'ERROR');
  // No salir - continuar monitoreando
});

// Iniciar monitoreo
log('🌟 Iniciando supervisor...');
monitorWorker().catch(error => {
  log(`❌ Error fatal en supervisor: ${error.message}`, 'ERROR');
  process.exit(1);
});
