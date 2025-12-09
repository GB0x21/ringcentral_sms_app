#!/usr/bin/env node

/**
 * SISTEMA DE MONITOREO INTELIGENTE 24/7
 * 
 * Este monitor se ejecuta cada hora y:
 * 1. Verifica que supervisor.js y worker.js estén corriendo
 * 2. Detecta mensajes stuck en "processing" por >5 minutos
 * 3. Verifica actividad del worker (mensajes completados en últimos 15 min)
 * 4. AUTO-SOLUCIONA problemas ejecutando post-checkpoint.sh
 * 5. Solo envía email si falla 3 veces consecutivas (3 horas)
 * 6. Genera reportes diarios con estadísticas completas
 */

// Cargar variables de entorno desde .env
require('dotenv').config({ path: '/home/ubuntu/ringcentral_sms_app/nextjs_space/.env' });

const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

const CONFIG = {
  CHECK_INTERVAL_HOURS: 1,
  STUCK_MESSAGE_THRESHOLD_MINUTES: 5,
  INACTIVITY_THRESHOLD_MINUTES: 15,
  MAX_CONSECUTIVE_FAILURES: 3,
  MAX_RESTARTS_PER_HOUR: 1,
  LOG_FILE: '/home/ubuntu/ringcentral_sms_app/monitor-24-7.log',
  STATE_FILE: '/home/ubuntu/ringcentral_sms_app/monitor-state.json',
  REPORTS_DIR: '/home/ubuntu/ringcentral_sms_app/monitor-reports',
  RECOVERY_SCRIPT: '/home/ubuntu/ringcentral_sms_app/post-checkpoint.sh'
};

// ============================================================================
// UTILIDADES DE LOGGING
// ============================================================================

function log(level, message, data = {}) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    level,
    message,
    ...data
  };
  
  const logLine = `[${timestamp}] [${level.toUpperCase()}] ${message} ${JSON.stringify(data)}\n`;
  
  // Escribir a archivo
  fs.appendFileSync(CONFIG.LOG_FILE, logLine);
  
  // Escribir a consola
  console.log(logLine.trim());
  
  return logEntry;
}

function serializeDetails(obj) {
  try {
    return JSON.stringify(obj, null, 2);
  } catch (error) {
    return JSON.stringify({ error: 'Failed to serialize details' });
  }
}

// ============================================================================
// GESTIÓN DE ESTADO PERSISTENTE
// ============================================================================

function loadState() {
  try {
    if (fs.existsSync(CONFIG.STATE_FILE)) {
      const data = fs.readFileSync(CONFIG.STATE_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    log('warn', 'Error loading state file, using defaults', { error: error.message });
  }
  
  return {
    consecutiveFailures: 0,
    lastRestartTime: null,
    restartsInLastHour: 0,
    lastSuccessfulCheck: null,
    totalChecks: 0,
    totalRestarts: 0,
    lastAlertSent: null
  };
}

function saveState(state) {
  try {
    fs.writeFileSync(CONFIG.STATE_FILE, JSON.stringify(state, null, 2));
  } catch (error) {
    log('error', 'Error saving state file', { error: error.message });
  }
}

// ============================================================================
// VERIFICACIÓN DE PROCESOS
// ============================================================================

function checkProcesses() {
  const results = {
    supervisorRunning: false,
    workerRunning: false,
    supervisorPid: null,
    workerPid: null
  };
  
  try {
    // Verificar supervisor.js
    const supervisorCheck = execSync(
      "ps aux | grep 'supervisor.js' | grep -v grep || true",
      { encoding: 'utf8' }
    ).trim();
    
    if (supervisorCheck) {
      results.supervisorRunning = true;
      const match = supervisorCheck.match(/\s+(\d+)\s+/);
      if (match) results.supervisorPid = match[1];
    }
    
    // Verificar worker.js
    const workerCheck = execSync(
      "ps aux | grep 'worker.js' | grep -v grep || true",
      { encoding: 'utf8' }
    ).trim();
    
    if (workerCheck) {
      results.workerRunning = true;
      const match = workerCheck.match(/\s+(\d+)\s+/);
      if (match) results.workerPid = match[1];
    }
    
    log('info', 'Process check completed', results);
  } catch (error) {
    log('error', 'Error checking processes', { error: error.message });
  }
  
  return results;
}

// ============================================================================
// VERIFICACIÓN DE COLA Y MENSAJES
// ============================================================================

async function checkQueue(prisma) {
  const results = {
    pending: 0,
    processing: 0,
    completed: 0,
    failed: 0,
    stuckMessages: [],
    recentActivity: false
  };
  
  try {
    // Contar mensajes por estado
    const counts = await prisma.queuedMessage.groupBy({
      by: ['status'],
      _count: true
    });
    
    counts.forEach(({ status, _count }) => {
      results[status] = _count;
    });
    
    // Detectar mensajes stuck (en processing por >5 minutos)
    const fiveMinutesAgo = new Date(Date.now() - CONFIG.STUCK_MESSAGE_THRESHOLD_MINUTES * 60 * 1000);
    const stuckMessages = await prisma.queuedMessage.findMany({
      where: {
        status: 'processing',
        OR: [
          {
            lastAttempt: {
              lt: fiveMinutesAgo
            }
          },
          {
            lastAttempt: null,
            createdAt: {
              lt: fiveMinutesAgo
            }
          }
        ]
      },
      select: {
        id: true,
        contactId: true,
        lastAttempt: true,
        createdAt: true
      }
    });
    
    results.stuckMessages = stuckMessages;
    
    // Verificar actividad reciente (mensajes completados en últimos 15 min)
    const fifteenMinutesAgo = new Date(Date.now() - CONFIG.INACTIVITY_THRESHOLD_MINUTES * 60 * 1000);
    const recentCompleted = await prisma.queuedMessage.count({
      where: {
        status: 'completed',
        processedAt: {
          gte: fifteenMinutesAgo
        }
      }
    });
    
    results.recentActivity = recentCompleted > 0;
    
    log('info', 'Queue check completed', {
      pending: results.pending,
      processing: results.processing,
      completed: results.completed,
      failed: results.failed,
      stuckCount: results.stuckMessages.length,
      recentActivity: results.recentActivity
    });
  } catch (error) {
    log('error', 'Error checking queue', { error: error.message });
    throw error;
  }
  
  return results;
}

// ============================================================================
// DETECCIÓN DE PROBLEMAS
// ============================================================================

function detectProblems(processCheck, queueCheck) {
  const problems = [];
  
  // Problema 1: Supervisor no está corriendo
  if (!processCheck.supervisorRunning) {
    problems.push({
      type: 'supervisor_down',
      severity: 'critical',
      message: 'Supervisor.js no está corriendo'
    });
  }
  
  // Problema 2: Worker no está corriendo
  if (!processCheck.workerRunning) {
    problems.push({
      type: 'worker_down',
      severity: 'critical',
      message: 'Worker.js no está corriendo'
    });
  }
  
  // Problema 3: Mensajes stuck
  if (queueCheck.stuckMessages.length > 0) {
    problems.push({
      type: 'stuck_messages',
      severity: 'high',
      message: `${queueCheck.stuckMessages.length} mensaje(s) stuck en processing`,
      details: queueCheck.stuckMessages
    });
  }
  
  // Problema 4: Worker inactivo con mensajes pendientes
  if (queueCheck.pending > 0 && !queueCheck.recentActivity) {
    problems.push({
      type: 'worker_inactive',
      severity: 'high',
      message: `Worker inactivo: ${queueCheck.pending} mensajes pendientes sin actividad en 15 minutos`
    });
  }
  
  return problems;
}

// ============================================================================
// AUTO-RECUPERACIÓN
// ============================================================================

function executeRecovery(state) {
  // Verificar límite de reinicios por hora
  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  if (state.lastRestartTime && state.lastRestartTime > oneHourAgo) {
    if (state.restartsInLastHour >= CONFIG.MAX_RESTARTS_PER_HOUR) {
      log('warn', 'Restart limit reached for this hour', {
        restartsInLastHour: state.restartsInLastHour,
        limit: CONFIG.MAX_RESTARTS_PER_HOUR
      });
      return false;
    }
  } else {
    // Resetear contador si pasó más de una hora
    state.restartsInLastHour = 0;
  }
  
  try {
    log('info', 'Executing recovery script', { script: CONFIG.RECOVERY_SCRIPT });
    
    const output = execSync(`bash ${CONFIG.RECOVERY_SCRIPT}`, {
      encoding: 'utf8',
      timeout: 120000, // 2 minutos timeout
      cwd: '/home/ubuntu/ringcentral_sms_app'
    });
    
    log('info', 'Recovery script completed successfully', {
      output: output.substring(0, 500) // Primeros 500 caracteres
    });
    
    // Actualizar estado
    state.lastRestartTime = Date.now();
    state.restartsInLastHour++;
    state.totalRestarts++;
    
    return true;
  } catch (error) {
    log('error', 'Recovery script failed', {
      error: error.message,
      stderr: error.stderr?.substring(0, 500)
    });
    return false;
  }
}

// ============================================================================
// ALERTAS POR EMAIL (PLACEHOLDER)
// ============================================================================

async function sendCriticalAlert(state, problems) {
  // TODO: Implementar envío de email cuando se configure el servicio
  log('critical', '🚨 ALERTA CRÍTICA: Sistema falló 3 veces consecutivas', {
    consecutiveFailures: state.consecutiveFailures,
    problems: problems,
    lastRestartTime: state.lastRestartTime,
    totalRestarts: state.totalRestarts
  });
  
  // Registrar en base de datos
  try {
    const prisma = new PrismaClient();
    await prisma.operationLog.create({
      data: {
        level: 'error',
        category: 'system_monitor',
        operation: 'critical_alert',
        message: '🚨 ALERTA CRÍTICA: Sistema falló 3 veces consecutivas',
        details: serializeDetails({
          consecutiveFailures: state.consecutiveFailures,
          problems: problems,
          totalRestarts: state.totalRestarts
        })
      }
    });
    await prisma.$disconnect();
  } catch (error) {
    log('error', 'Error logging critical alert to database', { error: error.message });
  }
  
  state.lastAlertSent = Date.now();
}

// ============================================================================
// GENERACIÓN DE REPORTES DIARIOS
// ============================================================================

async function generateDailyReport(prisma) {
  try {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    
    // Estadísticas de mensajes en últimas 24 horas
    const messagesLast24h = await prisma.queuedMessage.groupBy({
      by: ['status'],
      where: {
        createdAt: {
          gte: yesterday
        }
      },
      _count: true
    });
    
    const stats = {
      completed: 0,
      failed: 0,
      pending: 0,
      processing: 0
    };
    
    messagesLast24h.forEach(({ status, _count }) => {
      stats[status] = _count;
    });
    
    // Calcular tasa de éxito
    const total = stats.completed + stats.failed;
    const successRate = total > 0 ? ((stats.completed / total) * 100).toFixed(2) : 0;
    
    // Cargar estado del monitor
    const state = loadState();
    
    const report = {
      date: now.toISOString().split('T')[0],
      generatedAt: now.toISOString(),
      period: '24 hours',
      statistics: {
        messagesCompleted: stats.completed,
        messagesFailed: stats.failed,
        messagesPending: stats.pending,
        messagesProcessing: stats.processing,
        successRate: `${successRate}%`,
        messagesPerHour: (stats.completed / 24).toFixed(2)
      },
      monitoring: {
        totalChecks: state.totalChecks,
        totalRestarts: state.totalRestarts,
        consecutiveFailures: state.consecutiveFailures,
        lastSuccessfulCheck: state.lastSuccessfulCheck,
        lastRestartTime: state.lastRestartTime
      }
    };
    
    // Guardar reporte
    if (!fs.existsSync(CONFIG.REPORTS_DIR)) {
      fs.mkdirSync(CONFIG.REPORTS_DIR, { recursive: true });
    }
    
    const reportFile = path.join(CONFIG.REPORTS_DIR, `daily-${report.date}.json`);
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    
    log('info', 'Daily report generated', { file: reportFile, stats: report.statistics });
    
    return report;
  } catch (error) {
    log('error', 'Error generating daily report', { error: error.message });
    return null;
  }
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE MONITOREO
// ============================================================================

async function runHealthCheck() {
  log('info', '🔍 Starting health check');
  
  const state = loadState();
  state.totalChecks++;
  
  let prisma;
  
  try {
    // Inicializar Prisma
    prisma = new PrismaClient();
    
    // 1. Verificar procesos
    const processCheck = checkProcesses();
    
    // 2. Verificar cola
    const queueCheck = await checkQueue(prisma);
    
    // 3. Detectar problemas
    const problems = detectProblems(processCheck, queueCheck);
    
    if (problems.length === 0) {
      // ✅ Sistema saludable
      log('info', '✅ System healthy - No problems detected');
      state.consecutiveFailures = 0;
      state.lastSuccessfulCheck = Date.now();
      saveState(state);
      
      // Registrar en base de datos
      await prisma.operationLog.create({
        data: {
          level: 'info',
          category: 'system_monitor',
          operation: 'health_check',
          message: 'Health check passed',
          details: serializeDetails({
            processes: processCheck,
            queue: {
              pending: queueCheck.pending,
              processing: queueCheck.processing,
              completed: queueCheck.completed,
              failed: queueCheck.failed
            }
          })
        }
      });
      
      return;
    }
    
    // ⚠️ Problemas detectados
    log('warn', `⚠️ Problems detected: ${problems.length}`, { problems });
    
    // Registrar problemas en base de datos
    await prisma.operationLog.create({
      data: {
        level: 'warn',
        category: 'system_monitor',
        operation: 'health_check',
        message: `Problems detected: ${problems.map(p => p.type).join(', ')}`,
        details: serializeDetails({ problems })
      }
    });
    
    // 4. Intentar auto-recuperación
    const recoverySuccess = executeRecovery(state);
    
    if (recoverySuccess) {
      log('info', '🔧 Auto-recovery executed successfully');
      
      // Esperar 30 segundos para que el sistema se estabilice
      await new Promise(resolve => setTimeout(resolve, 30000));
      
      // Verificar si se solucionó
      const postRecoveryProcessCheck = checkProcesses();
      const postRecoveryQueueCheck = await checkQueue(prisma);
      const postRecoveryProblems = detectProblems(postRecoveryProcessCheck, postRecoveryQueueCheck);
      
      if (postRecoveryProblems.length === 0) {
        log('info', '✅ Auto-recovery successful - System restored');
        state.consecutiveFailures = 0;
        state.lastSuccessfulCheck = Date.now();
        
        await prisma.operationLog.create({
          data: {
            level: 'info',
            category: 'system_monitor',
            operation: 'auto_recovery',
            message: 'Auto-recovery successful',
            details: serializeDetails({
              originalProblems: problems,
              recoverySuccess: true
            })
          }
        });
      } else {
        log('warn', '⚠️ Auto-recovery completed but problems persist', {
          remainingProblems: postRecoveryProblems
        });
        state.consecutiveFailures++;
        
        await prisma.operationLog.create({
          data: {
            level: 'warn',
            category: 'system_monitor',
            operation: 'auto_recovery',
            message: 'Auto-recovery completed but problems persist',
            details: serializeDetails({
              originalProblems: problems,
              remainingProblems: postRecoveryProblems
            })
          }
        });
      }
    } else {
      log('error', '❌ Auto-recovery failed');
      state.consecutiveFailures++;
      
      await prisma.operationLog.create({
        data: {
          level: 'error',
          category: 'system_monitor',
          operation: 'auto_recovery',
          message: 'Auto-recovery failed',
          details: serializeDetails({ problems })
        }
      });
    }
    
    // 5. Verificar si necesitamos enviar alerta crítica
    if (state.consecutiveFailures >= CONFIG.MAX_CONSECUTIVE_FAILURES) {
      await sendCriticalAlert(state, problems);
    }
    
    saveState(state);
    
  } catch (error) {
    log('error', '❌ Health check failed with exception', {
      error: error.message,
      stack: error.stack
    });
    
    state.consecutiveFailures++;
    saveState(state);
    
    if (state.consecutiveFailures >= CONFIG.MAX_CONSECUTIVE_FAILURES) {
      await sendCriticalAlert(state, [{ type: 'monitor_error', message: error.message }]);
    }
  } finally {
    if (prisma) {
      await prisma.$disconnect();
    }
  }
  
  log('info', '🏁 Health check completed', {
    consecutiveFailures: state.consecutiveFailures,
    totalChecks: state.totalChecks,
    totalRestarts: state.totalRestarts
  });
}

// ============================================================================
// GENERACIÓN DE REPORTE DIARIO (SI ES NECESARIO)
// ============================================================================

async function checkAndGenerateDailyReport() {
  try {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const reportFile = path.join(CONFIG.REPORTS_DIR, `daily-${today}.json`);
    
    // Solo generar si no existe el reporte de hoy
    if (!fs.existsSync(reportFile)) {
      log('info', 'Generating daily report');
      const prisma = new PrismaClient();
      await generateDailyReport(prisma);
      await prisma.$disconnect();
    }
  } catch (error) {
    log('error', 'Error checking/generating daily report', { error: error.message });
  }
}

// ============================================================================
// EJECUCIÓN PRINCIPAL
// ============================================================================

async function main() {
  log('info', '🚀 Health Monitor Started', {
    version: '1.0.0',
    config: CONFIG
  });
  
  // Ejecutar health check
  await runHealthCheck();
  
  // Generar reporte diario si es necesario
  await checkAndGenerateDailyReport();
  
  log('info', '✅ Health Monitor Finished');
}

// Ejecutar
main().catch(error => {
  log('error', 'Fatal error in main', {
    error: error.message,
    stack: error.stack
  });
  process.exit(1);
});
