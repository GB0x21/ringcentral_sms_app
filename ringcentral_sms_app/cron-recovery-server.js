/**
 * Servidor HTTP simple para recuperación automática del sistema
 * Este servidor corre en el mismo servidor que PM2 y puede ejecutar comandos directamente
 * 
 * Uso: node cron-recovery-server.js
 * Puerto: 3099
 * 
 * Endpoints:
 *   GET /health - Verifica estado del sistema y auto-recupera si es necesario
 *   GET /recover - Ejecuta recuperación forzada
 *   GET /status - Estado detallado del sistema
 */

const http = require('http');
const { execSync, exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 3099;
const PROJECT_DIR = '/home/ubuntu/ringcentral_sms_app';
const PM2_BIN = '/home/ubuntu/.npm-global/bin/pm2';
const LOG_FILE = path.join(PROJECT_DIR, 'cron-recovery.log');

// Función para escribir logs
function log(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  console.log(logLine.trim());
  try {
    fs.appendFileSync(LOG_FILE, logLine);
  } catch (e) {}
}

// Verificar si el worker está corriendo
function checkWorkerStatus() {
  try {
    const pm2List = execSync(`${PM2_BIN} jlist 2>/dev/null || echo "[]"`, { 
      encoding: 'utf8',
      timeout: 10000 
    });
    const processes = JSON.parse(pm2List);
    const worker = processes.find(p => p.name === 'ringcentral-worker');
    
    if (!worker) {
      return { running: false, status: 'not_found', pid: null, uptime: 0, restarts: 0 };
    }
    
    const isOnline = worker.pm2_env?.status === 'online';
    const uptime = worker.pm2_env?.pm_uptime 
      ? Math.floor((Date.now() - worker.pm2_env.pm_uptime) / 1000) 
      : 0;
    
    return {
      running: isOnline,
      status: worker.pm2_env?.status || 'unknown',
      pid: worker.pid,
      uptime: uptime,
      restarts: worker.pm2_env?.restart_time || 0
    };
  } catch (error) {
    return { running: false, status: 'error', error: error.message, pid: null, uptime: 0, restarts: 0 };
  }
}

// Verificar si Guardian está corriendo
function checkGuardianStatus() {
  try {
    const pidFile = path.join(PROJECT_DIR, 'guardian.pid');
    if (!fs.existsSync(pidFile)) {
      return { running: false, pid: null };
    }
    
    const pid = fs.readFileSync(pidFile, 'utf8').trim();
    if (!pid) {
      return { running: false, pid: null };
    }
    
    const psCheck = execSync(`ps -p ${pid} 2>/dev/null || echo ""`, { encoding: 'utf8' });
    const running = psCheck.includes(pid);
    
    return { running, pid: running ? pid : null };
  } catch (error) {
    return { running: false, pid: null, error: error.message };
  }
}

// Ejecutar recuperación
function executeRecovery() {
  return new Promise((resolve) => {
    log('Iniciando recuperación del sistema...');
    
    exec(`cd ${PROJECT_DIR} && bash post-checkpoint.sh`, {
      timeout: 60000
    }, (error, stdout, stderr) => {
      if (error) {
        log(`Error en recuperación: ${error.message}`);
        resolve({ success: false, error: error.message });
      } else {
        log('Recuperación completada exitosamente');
        resolve({ success: true, output: stdout.slice(-500) });
      }
    });
  });
}

// Obtener estadísticas de la cola
async function getQueueStats() {
  try {
    const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');
    const prisma = new PrismaClient();
    
    const [pending, processing, completed, failed] = await Promise.all([
      prisma.queuedMessage.count({ where: { status: 'pending' } }),
      prisma.queuedMessage.count({ where: { status: 'processing' } }),
      prisma.queuedMessage.count({ where: { status: 'completed' } }),
      prisma.queuedMessage.count({ where: { status: 'failed' } })
    ]);
    
    await prisma.$disconnect();
    
    return { pending, processing, completed, failed, total: pending + processing + completed + failed };
  } catch (error) {
    return { error: error.message };
  }
}

// Crear servidor HTTP
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;
  
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  log(`Request: ${req.method} ${pathname}`);
  
  try {
    // GET /health - Verificación rápida con auto-recuperación
    if (pathname === '/health' || pathname === '/') {
      const worker = checkWorkerStatus();
      const guardian = checkGuardianStatus();
      const healthy = worker.running && guardian.running;
      
      if (!healthy) {
        log(`Sistema no saludable - Worker: ${worker.running}, Guardian: ${guardian.running}`);
        const recovery = await executeRecovery();
        
        if (recovery.success) {
          await new Promise(r => setTimeout(r, 5000));
          const workerAfter = checkWorkerStatus();
          const guardianAfter = checkGuardianStatus();
          
          res.statusCode = 200;
          res.end(JSON.stringify({
            status: workerAfter.running ? 'recovered' : 'recovery_attempted',
            timestamp: new Date().toISOString(),
            recovered: true,
            before: { worker: worker.running, guardian: guardian.running },
            after: { worker: workerAfter.running, guardian: guardianAfter.running }
          }));
          return;
        }
      }
      
      res.statusCode = healthy ? 200 : 503;
      res.end(JSON.stringify({
        status: healthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        worker: worker.running,
        guardian: guardian.running
      }));
      return;
    }
    
    // GET /recover - Forzar recuperación
    if (pathname === '/recover') {
      const workerBefore = checkWorkerStatus();
      const guardianBefore = checkGuardianStatus();
      
      log('Recuperación forzada solicitada');
      const recovery = await executeRecovery();
      
      await new Promise(r => setTimeout(r, 5000));
      
      const workerAfter = checkWorkerStatus();
      const guardianAfter = checkGuardianStatus();
      
      res.statusCode = recovery.success ? 200 : 500;
      res.end(JSON.stringify({
        status: recovery.success ? 'recovered' : 'failed',
        timestamp: new Date().toISOString(),
        before: { worker: workerBefore, guardian: guardianBefore },
        after: { worker: workerAfter, guardian: guardianAfter },
        recovery: recovery
      }));
      return;
    }
    
    // GET /status - Estado detallado
    if (pathname === '/status') {
      const worker = checkWorkerStatus();
      const guardian = checkGuardianStatus();
      const queue = await getQueueStats();
      
      res.statusCode = 200;
      res.end(JSON.stringify({
        status: worker.running && guardian.running ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
        worker,
        guardian,
        queue,
        server: {
          uptime: process.uptime(),
          memory: process.memoryUsage()
        }
      }));
      return;
    }
    
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found', availableEndpoints: ['/health', '/recover', '/status'] }));
    
  } catch (error) {
    log(`Error: ${error.message}`);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: error.message }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  log(`Servidor de recuperación iniciado en puerto ${PORT}`);
  log(`Endpoints: /health, /recover, /status`);
});

server.on('error', (error) => {
  log(`Error del servidor: ${error.message}`);
  if (error.code === 'EADDRINUSE') {
    log(`Puerto ${PORT} ya está en uso`);
  }
});

process.on('SIGTERM', () => {
  log('Cerrando servidor...');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  log('Cerrando servidor...');
  server.close(() => process.exit(0));
});
