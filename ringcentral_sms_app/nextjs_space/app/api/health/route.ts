
import { NextRequest, NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';
import { prisma } from '@/lib/db';
import { execSync, exec } from 'child_process';
import { existsSync } from 'fs';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Obtener rutas dinámicamente en runtime
function getProjectDir(): string {
  return process.env.PROJECT_DIR || (process.env.HOME ? `${process.env.HOME}/ringcentral_sms_app` : '');
}

function getPM2Bin(): string {
  return process.env.PM2_BIN || (process.env.HOME ? `${process.env.HOME}/.npm-global/bin/pm2` : 'pm2');
}

// Verificar si estamos en producción real (donde existen los archivos)
function isProductionEnvironment(): boolean {
  try {
    const projectDir = getProjectDir();
    const pm2Bin = getPM2Bin();
    if (!projectDir || !pm2Bin) return false;
    return existsSync(projectDir) && existsSync(pm2Bin);
  } catch {
    return false;
  }
}

// Auto-recovery: Iniciar Guardian y Worker si no están corriendo
async function ensureSystemRunning() {
  // En preview/testing, no intentar auto-recuperación
  if (!isProductionEnvironment()) {
    return { recovered: false, environment: 'preview' };
  }

  const PROJECT_DIR = getProjectDir();
  const PM2_BIN = getPM2Bin();

  try {
    // Verificar si Guardian está corriendo
    let guardianRunning = false;
    try {
      const guardianPid = execSync(`cat ${PROJECT_DIR}/guardian.pid 2>/dev/null || echo ""`, { encoding: 'utf8' }).trim();
      if (guardianPid) {
        const psCheck = execSync(`ps -p ${guardianPid} 2>/dev/null || echo ""`, { encoding: 'utf8' });
        guardianRunning = psCheck.includes(guardianPid);
      }
    } catch (e) {
      guardianRunning = false;
    }

    // Verificar si Worker está corriendo en PM2
    let workerRunning = false;
    try {
      const pm2List = execSync(`timeout 5 ${PM2_BIN} jlist 2>/dev/null || echo "[]"`, { encoding: 'utf8', timeout: 6000 });
      const processes = JSON.parse(pm2List);
      const worker = processes.find((p: any) => p.name === 'ringcentral-worker');
      workerRunning = worker && worker.pm2_env?.status === 'online';
    } catch (e) {
      workerRunning = false;
    }

    // Si alguno no está corriendo, ejecutar post-checkpoint.sh
    if (!guardianRunning || !workerRunning) {
      console.log('[Health] AUTO-RECOVERY: Sistema detenido detectado, iniciando recuperación...');
      console.log(`[Health] Guardian: ${guardianRunning ? 'OK' : 'DETENIDO'}, Worker: ${workerRunning ? 'OK' : 'DETENIDO'}`);
      
      // Ejecutar post-checkpoint.sh en background sin esperar
      exec(`cd ${PROJECT_DIR} && bash post-checkpoint.sh >> /tmp/auto-recovery.log 2>&1`, (error) => {
        if (error) {
          console.error('[Health] AUTO-RECOVERY error:', error.message);
        } else {
          console.log('[Health] AUTO-RECOVERY completado');
        }
      });
      
      return { recovered: true, guardianWasRunning: guardianRunning, workerWasRunning: workerRunning };
    }
    
    return { recovered: false, guardianRunning, workerRunning };
  } catch (error: any) {
    console.error('[Health] Error in ensureSystemRunning:', error.message);
    return { recovered: false, error: error.message };
  }
}

// Verificar si el worker independiente está funcionando
async function checkIndependentWorker() {
  // En preview/testing, retornar estado simulado
  if (!isProductionEnvironment()) {
    return { 
      running: true, 
      paused: false, 
      pid: 'preview',
      uptime: 0,
      status: 'online',
      restarts: 0,
      supervisor: { running: true, pid: 'preview' },
      environment: 'preview'
    };
  }

  const PM2_BIN = getPM2Bin();

  try {
    // Obtener lista de procesos PM2 con timeout de 5 segundos
    const pm2List = execSync(`timeout 5 ${PM2_BIN} jlist 2>/dev/null || echo "[]"`, {
      encoding: 'utf8',
      timeout: 6000
    });
    
    const processes = JSON.parse(pm2List);
    const worker = processes.find((p: any) => p.name === 'ringcentral-worker');
    const supervisor = processes.find((p: any) => p.name === 'worker-supervisor' || p.name === 'system-supervisor');
    
    if (!worker) {
      return { 
        running: false, 
        paused: false, 
        pid: null,
        uptime: null,
        status: 'stopped'
      };
    }
    
    // Worker está corriendo si está "online" y no ha sido reiniciado muchas veces
    const isHealthy = worker.pm2_env.status === 'online';
    const uptime = worker.pm2_env.pm_uptime 
      ? Math.floor((Date.now() - worker.pm2_env.pm_uptime) / 1000) 
      : 0;
    
    return {
      running: isHealthy,
      paused: false,
      pid: worker.pid,
      uptime: uptime,
      status: worker.pm2_env.status,
      restarts: worker.pm2_env.restart_time || 0,
      supervisor: supervisor ? {
        running: supervisor.pm2_env.status === 'online',
        pid: supervisor.pid
      } : { running: false, pid: null }
    };
  } catch (error: any) {
    console.error('[Health] Error checking independent worker:', error.message);
    return { 
      running: false, 
      paused: false, 
      pid: null,
      uptime: null,
      status: 'error',
      error: error.message
    };
  }
}

// GET /api/health - Health check del sistema
export async function GET(request: NextRequest) {
  try {
    // AUTO-RECOVERY: Verificar y recuperar sistema si está detenido
    const recoveryStatus = await ensureSystemRunning();
    
    // Verificar worker independiente
    const workerStatus = await checkIndependentWorker();
    
    // Obtener estadísticas de cola desde la base de datos directamente
    const [pending, processing, completed, failed] = await Promise.all([
      prisma.queuedMessage.count({ where: { status: 'pending' } }),
      prisma.queuedMessage.count({ where: { status: 'processing' } }),
      prisma.queuedMessage.count({ where: { status: 'completed' } }),
      prisma.queuedMessage.count({ where: { status: 'failed' } })
    ]);
    
    const total = pending + processing + completed + failed;
    
    // Calcular último mensaje procesado
    const lastProcessed = await prisma.queuedMessage.findFirst({
      where: { status: 'completed' },
      orderBy: { processedAt: 'desc' },
      select: { processedAt: true }
    });
    
    const lastProcessedSecondsAgo = lastProcessed?.processedAt
      ? Math.floor((Date.now() - lastProcessed.processedAt.getTime()) / 1000)
      : null;
    
    // Verificar estado de la base de datos
    const dbHealthy = await prisma.$queryRaw`SELECT 1 as healthy`;
    
    // Obtener estadísticas de campañas activas
    const activeCampaigns = await prisma.campaign.count({
      where: { status: 'sending' }
    });
    
    // Obtener mensajes con errores recientes (últimas 24 horas)
    const recentFailures = await prisma.queuedMessage.count({
      where: {
        status: 'failed',
        processedAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
        }
      }
    });
    
    // Calcular tasa de éxito (últimas 24 horas)
    const recentMessages = await prisma.message.count({
      where: {
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
        }
      }
    });
    
    const successfulMessages = await prisma.message.count({
      where: {
        status: 'sent',
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
        }
      }
    });
    
    const successRate = recentMessages > 0 
      ? ((successfulMessages / recentMessages) * 100).toFixed(2)
      : '0.00';
    
    // Estimar tiempo de finalización (10 segundos por mensaje)
    const estimatedTimeMinutes = pending > 0 
      ? Math.ceil((pending * 10) / 60)
      : 0;
    
    return NextResponse.json({
      status: workerStatus.running ? 'healthy' : (recoveryStatus.recovered ? 'recovering' : 'degraded'),
      timestamp: new Date().toISOString(),
      autoRecovery: recoveryStatus,
      worker: {
        running: workerStatus.running,
        paused: workerStatus.paused,
        pid: workerStatus.pid,
        uptime: workerStatus.uptime,
        status: workerStatus.status,
        restarts: workerStatus.restarts,
        supervisor: workerStatus.supervisor,
        rateLimit: '10 mensajes MMS/minuto (6s entre mensajes)',
        lastProcessedSecondsAgo
      },
      queue: {
        pending,
        processing,
        completed,
        failed,
        total,
        estimatedTimeMinutes
      },
      campaigns: {
        active: activeCampaigns
      },
      metrics: {
        last24Hours: {
          totalMessages: recentMessages,
          successful: successfulMessages,
          failed: recentFailures,
          successRate: `${successRate}%`
        }
      },
      database: {
        healthy: !!dbHealthy
      }
    });
  } catch (error: any) {
    console.error('Health check error:', error);
    return NextResponse.json(
      { 
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      },
      { status: 500 }
    );
  }
}
