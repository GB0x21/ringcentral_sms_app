#!/usr/bin/env node
/**
 * STANDALONE GUARDIAN - Guardián Independiente del Worker
 * 
 * Este proceso NO usa PM2 para sí mismo. Corre como proceso Node.js puro.
 * Verifica cada 5 minutos si el worker está enviando mensajes.
 * Si detecta que está detenido, lo reinicia vía PM2.
 */

const { PrismaClient } = require('@prisma/client');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);

const prisma = new PrismaClient();

// Configuración
const CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutos
const STALL_THRESHOLD = 2; // minutos sin actividad
const PM2_PATH = '/home/ubuntu/.npm-global/bin/pm2';
const WORKER_DIR = '/home/ubuntu/ringcentral_sms_app';

let checkCount = 0;

function log(message) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

async function checkWorkerStatus() {
  try {
    // 1. Verificar si hay mensajes pendientes
    const pendingCount = await prisma.queuedMessage.count({
      where: { status: 'pending' }
    });

    if (pendingCount === 0) {
      log(`✓ No hay mensajes pendientes`);
      return { needsRestart: false, reason: 'no_pending' };
    }

    // 2. Verificar último mensaje completado
    const lastCompleted = await prisma.queuedMessage.findFirst({
      where: { status: 'completed' },
      orderBy: { processedAt: 'desc' },
      select: { processedAt: true }
    });

    if (!lastCompleted) {
      log(`⚠ Hay ${pendingCount} mensajes pendientes pero ninguno completado`);
      return { needsRestart: true, reason: 'no_completed', pendingCount };
    }

    const minutesSinceLastSend = Math.floor(
      (Date.now() - new Date(lastCompleted.processedAt).getTime()) / 60000
    );

    if (minutesSinceLastSend > STALL_THRESHOLD) {
      log(`🔴 Worker detenido: ${minutesSinceLastSend}min sin enviar (${pendingCount} pendientes)`);
      return { needsRestart: true, reason: 'stalled', minutesSinceLastSend, pendingCount };
    }

    log(`✅ Worker activo: último envío hace ${minutesSinceLastSend}min (${pendingCount} pendientes)`);
    return { needsRestart: false, reason: 'active', minutesSinceLastSend, pendingCount };

  } catch (error) {
    log(`❌ Error verificando estado: ${error.message}`);
    return { needsRestart: false, reason: 'error', error: error.message };
  }
}

async function restartWorker() {
  try {
    log('🔄 Reiniciando worker...');

    // Configurar PATH y ENV
    const env = {
      ...process.env,
      PATH: `${process.env.PATH}:/home/ubuntu/.npm-global/bin`,
      HOME: '/home/ubuntu'
    };

    // Matar procesos existentes
    try {
      await execAsync(`${PM2_PATH} delete all`, { cwd: WORKER_DIR, env });
      log('  - Procesos anteriores eliminados');
    } catch (e) {
      log('  - No había procesos previos');
    }

    // Iniciar worker
    await execAsync(
      `${PM2_PATH} start worker.js --name ringcentral-worker --time`,
      { cwd: WORKER_DIR, env }
    );
    log('  - Worker iniciado');

    // Guardar configuración
    await execAsync(`${PM2_PATH} save`, { cwd: WORKER_DIR, env });
    log('  - Configuración guardada');

    log('✅ Worker reiniciado exitosamente');
    return true;

  } catch (error) {
    log(`❌ Error reiniciando worker: ${error.message}`);
    return false;
  }
}

async function mainLoop() {
  log('═══════════════════════════════════════════════════════');
  log('🛡️  STANDALONE GUARDIAN INICIADO');
  log(`📋 Verificando cada ${CHECK_INTERVAL / 60000} minutos`);
  log(`⏱️  Umbral de inactividad: ${STALL_THRESHOLD} minutos`);
  log('═══════════════════════════════════════════════════════');

  while (true) {
    try {
      checkCount++;
      log(`\n[Check #${checkCount}] Verificando worker...`);

      const status = await checkWorkerStatus();

      if (status.needsRestart) {
        const restarted = await restartWorker();
        if (restarted) {
          log('⏳ Esperando 30s para que el worker se estabilice...');
          await new Promise(resolve => setTimeout(resolve, 30000));
          
          // Verificar que efectivamente se reinició
          const verifyStatus = await checkWorkerStatus();
          if (verifyStatus.needsRestart) {
            log('⚠️  El worker aún parece detenido después del reinicio');
          } else {
            log('✅ Worker verificado: enviando mensajes correctamente');
          }
        }
      }

    } catch (error) {
      log(`❌ Error en loop principal: ${error.message}`);
    }

    // Esperar hasta el próximo check
    log(`😴 Durmiendo ${CHECK_INTERVAL / 60000} minutos hasta el próximo check...`);
    await new Promise(resolve => setTimeout(resolve, CHECK_INTERVAL));
  }
}

// Manejo de señales para shutdown graceful
process.on('SIGINT', async () => {
  log('\n🛑 Recibida señal de terminación (SIGINT)');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  log('\n🛑 Recibida señal de terminación (SIGTERM)');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  log(`❌ Excepción no capturada: ${error.message}`);
  log('   Continuando ejecución...');
});

process.on('unhandledRejection', (reason) => {
  log(`❌ Promise rechazada sin manejar: ${reason}`);
  log('   Continuando ejecución...');
});

// Iniciar el loop principal
mainLoop().catch((error) => {
  log(`💥 Error fatal en loop principal: ${error.message}`);
  process.exit(1);
});
