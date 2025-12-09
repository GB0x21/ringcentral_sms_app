/**
 * GUARDIAN PM2 - Vigilante del Worker
 * Verifica cada 15 segundos que el worker esté activo
 * Se ejecuta como proceso PM2 separado
 */

const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, 'guardian-pm2.log');
const PM2_PATH = '/home/ubuntu/.npm-global/bin/pm2';
const WORKER_DIR = __dirname;

function log(message) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${message}\n`;
    fs.appendFileSync(LOG_FILE, logLine);
    console.log(logLine.trim());
}

function execPromise(cmd) {
    return new Promise((resolve, reject) => {
        exec(cmd, { 
            cwd: WORKER_DIR,
            env: { ...process.env, PATH: `${process.env.PATH}:/home/ubuntu/.npm-global/bin` }
        }, (error, stdout, stderr) => {
            if (error) reject(error);
            else resolve(stdout);
        });
    });
}

async function checkWorker() {
    try {
        const output = await execPromise(`${PM2_PATH} jlist 2>/dev/null`);
        const processes = JSON.parse(output || '[]');
        const worker = processes.find(p => p.name === 'ringcentral-worker');
        
        if (!worker) {
            return { online: false, reason: 'not_found' };
        }
        
        if (worker.pm2_env.status !== 'online') {
            return { online: false, reason: worker.pm2_env.status };
        }
        
        return { online: true, pid: worker.pid, uptime: worker.pm2_env.pm_uptime };
    } catch (error) {
        return { online: false, reason: 'error', error: error.message };
    }
}

async function restartWorker() {
    log('🔴 REINICIANDO WORKER...');
    
    try {
        // Primero intentar resurrect
        await execPromise(`${PM2_PATH} resurrect 2>/dev/null || true`);
        await new Promise(r => setTimeout(r, 2000));
        
        const status = await checkWorker();
        if (status.online) {
            log('✅ Worker resucitado exitosamente');
            return true;
        }
        
        // Si no funcionó, reinicio manual
        await execPromise(`${PM2_PATH} delete ringcentral-worker 2>/dev/null || true`);
        await execPromise(`${PM2_PATH} start ${WORKER_DIR}/worker.js --name ringcentral-worker`);
        await execPromise(`${PM2_PATH} save --force`);
        
        log('✅ Worker reiniciado manualmente');
        return true;
    } catch (error) {
        log(`❌ Error al reiniciar: ${error.message}`);
        return false;
    }
}

let failCount = 0;
let checkCount = 0;

async function guardianLoop() {
    checkCount++;
    
    const status = await checkWorker();
    
    if (status.online) {
        failCount = 0;
        // Log cada 20 verificaciones (~5 minutos)
        if (checkCount % 20 === 0) {
            log(`✅ Worker online (PID: ${status.pid})`);
        }
    } else {
        failCount++;
        log(`⚠️ Worker offline: ${status.reason} (fallo ${failCount}/2)`);
        
        if (failCount >= 2) {
            await restartWorker();
            failCount = 0;
        }
    }
    
    // Siguiente verificación en 15 segundos
    setTimeout(guardianLoop, 15000);
}

log('=======================================');
log('🛡️ GUARDIAN PM2 INICIADO');
log('   Verificación cada 15 segundos');
log('   Protección continua del worker');
log('=======================================');

// Iniciar loop
guardianLoop();
