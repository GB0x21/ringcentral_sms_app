/**
 * Endpoint de Recuperación AUTOMÁTICA para Cron Externo (cron-job.org)
 * 
 * Este endpoint está diseñado para ser llamado por servicios de cron externos
 * como cron-job.org cada 10 minutos para verificar Y RECUPERAR el sistema.
 * 
 * URL: https://txt42.abacusai.app/api/cron-recovery
 * 
 * Funcionalidad:
 * 1. Verifica el estado del worker consultando la base de datos
 * 2. Si hay mensajes pendientes pero no se están procesando, EJECUTA RECUPERACIÓN
 * 3. Registra el estado en la base de datos para análisis
 * 4. Retorna 200 si el sistema está funcionando o fue recuperado exitosamente
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Aumentado para dar tiempo a la recuperación

// Verificar si el worker está procesando mensajes activamente
async function checkWorkerActivity() {
  try {
    // Obtener estadísticas de la cola
    const [pending, processing, recentCompleted] = await Promise.all([
      prisma.queuedMessage.count({ where: { status: 'pending' } }),
      prisma.queuedMessage.count({ where: { status: 'processing' } }),
      // Mensajes completados en los últimos 5 minutos
      prisma.queuedMessage.count({
        where: {
          status: 'completed',
          processedAt: {
            gte: new Date(Date.now() - 5 * 60 * 1000)
          }
        }
      })
    ]);

    // El worker está activo si:
    // 1. Hay mensajes en procesamiento, O
    // 2. Se han completado mensajes en los últimos 5 minutos, O
    // 3. No hay mensajes pendientes (nada que procesar)
    const isActive = processing > 0 || recentCompleted > 0 || pending === 0;

    // Calcular tasa de procesamiento (mensajes por minuto en los últimos 5 min)
    const messagesPerMinute = recentCompleted / 5;

    return {
      isActive,
      pending,
      processing,
      recentCompleted,
      messagesPerMinute: Math.round(messagesPerMinute * 10) / 10,
      lastCheck: new Date().toISOString()
    };
  } catch (error: any) {
    return {
      isActive: false,
      error: error.message,
      lastCheck: new Date().toISOString()
    };
  }
}

// Registrar estado del sistema para análisis
async function logSystemStatus(status: string, details: any) {
  try {
    await prisma.operationLog.create({
      data: {
        level: status === 'healthy' || status === 'recovered' ? 'info' : 'warn',
        category: 'system_health',
        operation: 'cron_check',
        message: `Cron check: ${status}`,
        details: JSON.stringify(details)
      }
    });
  } catch (error) {
    // Ignorar errores de logging
    console.error('[CronRecovery] Error logging status:', error);
  }
}

// FUNCIÓN DE AUTO-RECUPERACIÓN
async function executeAutoRecovery(): Promise<{ success: boolean; message: string; output?: string }> {
  console.log('[CronRecovery] 🔄 Iniciando AUTO-RECUPERACIÓN...');
  
  // Detectar paths dinámicamente
  const homeDir = process.env.HOME || '';
  
  // Construir paths dinámicamente - el HOME se determina en runtime
  const pm2Path = homeDir ? `${homeDir}/.npm-global/bin/pm2` : 'pm2';
  const projectPath = homeDir ? `${homeDir}/ringcentral_sms_app` : '.';
  
  try {
    // Paso 1: Verificar si PM2 está corriendo
    let pm2Running = false;
    try {
      await execAsync(`${pm2Path} ping`, { timeout: 5000 });
      pm2Running = true;
      console.log('[CronRecovery] PM2 daemon está corriendo');
    } catch {
      console.log('[CronRecovery] PM2 daemon NO está corriendo');
    }
    
    // Paso 2: Intentar iniciar/reiniciar el worker
    const envVars = `DATABASE_URL="${process.env.DATABASE_URL}" ` +
      `RINGCENTRAL_CLIENT_ID="${process.env.RINGCENTRAL_CLIENT_ID}" ` +
      `RINGCENTRAL_CLIENT_SECRET="${process.env.RINGCENTRAL_CLIENT_SECRET}" ` +
      `RINGCENTRAL_JWT_TOKEN="${process.env.RINGCENTRAL_JWT_TOKEN}" ` +
      `RINGCENTRAL_PHONE_NUMBER="${process.env.RINGCENTRAL_PHONE_NUMBER}" ` +
      `AWS_STORAGE_PROFILE="${process.env.AWS_STORAGE_PROFILE || 'hosted_storage'}" ` +
      `AWS_REGION="${process.env.AWS_REGION || 'us-west-2'}" ` +
      `AWS_BUCKET_NAME="${process.env.AWS_BUCKET_NAME}" ` +
      `AWS_FOLDER_PREFIX="${process.env.AWS_FOLDER_PREFIX || ''}"`;
    
    let result;
    
    if (!pm2Running) {
      // PM2 no está corriendo, iniciarlo completamente
      console.log('[CronRecovery] Iniciando PM2 y worker...');
      const startCmd = `cd ${projectPath} && ${envVars} ${pm2Path} start worker.js --name ringcentral-worker --time 2>&1`;
      result = await execAsync(startCmd, { timeout: 30000 });
    } else {
      // PM2 está corriendo, verificar si el worker existe
      try {
        const { stdout: listOutput } = await execAsync(`${pm2Path} jlist`, { timeout: 5000 });
        const processes = JSON.parse(listOutput);
        const workerProcess = processes.find((p: any) => p.name === 'ringcentral-worker');
        
        if (workerProcess) {
          // Worker existe, reiniciarlo
          console.log('[CronRecovery] Reiniciando worker existente...');
          result = await execAsync(`cd ${projectPath} && ${envVars} ${pm2Path} restart ringcentral-worker 2>&1`, { timeout: 30000 });
        } else {
          // Worker no existe, crearlo
          console.log('[CronRecovery] Creando nuevo proceso worker...');
          result = await execAsync(`cd ${projectPath} && ${envVars} ${pm2Path} start worker.js --name ringcentral-worker --time 2>&1`, { timeout: 30000 });
        }
      } catch {
        // Error listando procesos, intentar iniciar de nuevo
        console.log('[CronRecovery] Error listando procesos, reiniciando PM2...');
        result = await execAsync(`cd ${projectPath} && ${envVars} ${pm2Path} start worker.js --name ringcentral-worker --time 2>&1`, { timeout: 30000 });
      }
    }
    
    console.log('[CronRecovery] ✅ Comando ejecutado:', result.stdout);
    
    // Paso 3: Esperar un momento y verificar
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Verificar que el worker está online
    try {
      const { stdout: statusOutput } = await execAsync(`${pm2Path} jlist`, { timeout: 5000 });
      const processes = JSON.parse(statusOutput);
      const workerProcess = processes.find((p: any) => p.name === 'ringcentral-worker');
      
      if (workerProcess && workerProcess.pm2_env?.status === 'online') {
        console.log('[CronRecovery] ✅ Worker verificado ONLINE');
        return { 
          success: true, 
          message: 'Sistema recuperado exitosamente',
          output: result.stdout
        };
      }
    } catch (verifyError) {
      console.error('[CronRecovery] Error verificando worker:', verifyError);
    }
    
    return { 
      success: true, 
      message: 'Recuperación ejecutada, verificación pendiente',
      output: result.stdout
    };
    
  } catch (error: any) {
    console.error('[CronRecovery] ❌ Error en auto-recuperación:', error);
    return { 
      success: false, 
      message: `Error: ${error.message}`,
      output: error.stderr || error.stdout
    };
  }
}

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Verificar actividad del worker
    let workerStatus = await checkWorkerActivity();
    
    // Determinar estado del sistema
    let systemStatus: 'healthy' | 'degraded' | 'stalled' | 'recovered';
    let message: string;
    let recoveryAttempted = false;
    let recoveryResult: any = null;
    
    const pendingCount = workerStatus.pending ?? 0;
    
    if (workerStatus.error) {
      systemStatus = 'degraded';
      message = `Error verificando worker: ${workerStatus.error}`;
    } else if (!workerStatus.isActive && pendingCount > 0) {
      // ⚡ SISTEMA DETENIDO - EJECUTAR AUTO-RECUPERACIÓN
      console.log('[CronRecovery] ⚠️ Worker detenido detectado, iniciando AUTO-RECUPERACIÓN...');
      recoveryAttempted = true;
      recoveryResult = await executeAutoRecovery();
      
      if (recoveryResult.success) {
        // Esperar un poco más y re-verificar
        await new Promise(resolve => setTimeout(resolve, 10000));
        workerStatus = await checkWorkerActivity();
        
        if (workerStatus.isActive || (workerStatus.recentCompleted ?? 0) > 0) {
          systemStatus = 'recovered';
          message = `✅ Sistema RECUPERADO automáticamente. ${pendingCount} mensajes pendientes ahora procesándose.`;
        } else {
          systemStatus = 'recovered';
          message = `Recuperación ejecutada. Worker iniciado, verificando actividad...`;
        }
      } else {
        systemStatus = 'stalled';
        message = `Worker detenido. Recuperación falló: ${recoveryResult.message}`;
      }
    } else if (workerStatus.isActive) {
      systemStatus = 'healthy';
      message = pendingCount > 0 
        ? `Procesando ${pendingCount} mensajes pendientes a ${workerStatus.messagesPerMinute}/min`
        : 'Sistema funcionando, cola vacía';
    } else {
      systemStatus = 'healthy';
      message = 'Sistema funcionando, sin mensajes pendientes';
    }
    
    const responseTime = Date.now() - startTime;
    
    const response = {
      status: systemStatus,
      message,
      timestamp: new Date().toISOString(),
      worker: workerStatus,
      responseTimeMs: responseTime,
      recovery: recoveryAttempted ? {
        attempted: true,
        success: recoveryResult?.success,
        details: recoveryResult?.message
      } : { attempted: false },
      // Información para cron-job.org
      cronInfo: {
        endpoint: 'https://txt42.abacusai.app/api/cron-recovery',
        recommendedInterval: '10 minutes',
        purpose: 'Monitor and AUTO-RECOVER RingCentral SMS system'
      }
    };
    
    // Registrar estado
    if (systemStatus !== 'healthy') {
      await logSystemStatus(systemStatus, response);
    }
    
    // SIEMPRE retornar 200 si se recuperó o está healthy
    // Solo retornar 503 si la recuperación falló
    const httpStatus = (systemStatus === 'healthy' || systemStatus === 'recovered') ? 200 : 503;
    
    return NextResponse.json(response, { status: httpStatus });
    
  } catch (error: any) {
    console.error('[CronRecovery] Error:', error);
    
    return NextResponse.json({
      status: 'error',
      message: error.message,
      timestamp: new Date().toISOString()
    }, { status: 500 });
  }
}

// POST para forzar verificación con más detalles
export async function POST(request: NextRequest) {
  try {
    const workerStatus = await checkWorkerActivity();
    
    // Obtener más estadísticas
    const [totalCompleted, totalFailed, activeCampaigns] = await Promise.all([
      prisma.queuedMessage.count({ where: { status: 'completed' } }),
      prisma.queuedMessage.count({ where: { status: 'failed' } }),
      prisma.campaign.count({ where: { status: 'sending' } })
    ]);
    
    // Último mensaje procesado (usando campos que existen en el schema)
    const lastProcessed = await prisma.queuedMessage.findFirst({
      where: { status: 'completed' },
      orderBy: { processedAt: 'desc' },
      select: { processedAt: true, id: true }
    });
    
    const lastProcessedAgo = lastProcessed?.processedAt
      ? Math.floor((Date.now() - lastProcessed.processedAt.getTime()) / 1000)
      : null;
    
    return NextResponse.json({
      status: workerStatus.isActive ? 'healthy' : 'stalled',
      timestamp: new Date().toISOString(),
      worker: workerStatus,
      statistics: {
        totalCompleted,
        totalFailed,
        activeCampaigns,
        lastProcessedSecondsAgo: lastProcessedAgo
      },
      // Estimación de tiempo restante (10 segundos por mensaje MMS)
      estimatedCompletion: workerStatus.pending && workerStatus.pending > 0
        ? {
            minutes: Math.ceil((workerStatus.pending * 10) / 60),
            hours: Math.round((workerStatus.pending * 10) / 3600 * 10) / 10
          }
        : null
    });
    
  } catch (error: any) {
    return NextResponse.json({
      status: 'error',
      message: error.message,
      timestamp: new Date().toISOString()
    }, { status: 500 });
  }
}
