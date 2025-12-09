import { NextRequest, NextResponse } from 'next/server';
import { execSync } from 'child_process';
import { existsSync } from 'fs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Obtener rutas dinámicamente en runtime
function getProjectDir(): string {
  return process.env.PROJECT_DIR || (process.env.HOME ? `${process.env.HOME}/ringcentral_sms_app` : '');
}

function getPM2Bin(): string {
  return process.env.PM2_BIN || (process.env.HOME ? `${process.env.HOME}/.npm-global/bin/pm2` : 'pm2');
}

// Verificar si estamos en producción real (no en preview/testing)
function isProductionEnvironment(): boolean {
  try {
    const projectDir = getProjectDir();
    const pm2Bin = getPM2Bin();
    // Si las rutas están vacías, estamos en preview
    if (!projectDir || !pm2Bin) return false;
    // Si el directorio del proyecto no existe, estamos en preview
    if (!existsSync(projectDir)) return false;
    // Si PM2 no está disponible, estamos en preview
    if (!existsSync(pm2Bin)) return false;
    return true;
  } catch {
    return false;
  }
}

// Este endpoint verifica y recupera el sistema automáticamente
// Puede ser llamado periódicamente desde el frontend
export async function GET(request: NextRequest) {
  // En entorno de preview/testing, retornar estado simulado
  if (!isProductionEnvironment()) {
    return NextResponse.json({
      status: 'healthy',
      message: 'Sistema en modo preview/testing',
      timestamp: new Date().toISOString(),
      environment: 'preview',
      guardian: { running: true, pid: 'N/A' },
      worker: { running: true, pid: 'N/A', uptime: 0 }
    });
  }

  const PROJECT_DIR = getProjectDir();
  const PM2_BIN = getPM2Bin();

  try {
    // Verificar si Guardian está corriendo
    let guardianRunning = false;
    let guardianPid = '';
    try {
      guardianPid = execSync(`cat ${PROJECT_DIR}/guardian.pid 2>/dev/null || echo ""`, { encoding: 'utf8' }).trim();
      if (guardianPid) {
        const psCheck = execSync(`ps -p ${guardianPid} 2>/dev/null || echo ""`, { encoding: 'utf8' });
        guardianRunning = psCheck.includes(guardianPid);
      }
    } catch (e) {
      guardianRunning = false;
    }

    // Verificar si Worker está corriendo en PM2
    let workerRunning = false;
    let workerPid = '';
    let workerUptime = 0;
    try {
      const pm2List = execSync(`timeout 5 ${PM2_BIN} jlist 2>/dev/null || echo "[]"`, { encoding: 'utf8', timeout: 6000 });
      const processes = JSON.parse(pm2List);
      const worker = processes.find((p: any) => p.name === 'ringcentral-worker');
      if (worker) {
        workerRunning = worker.pm2_env?.status === 'online';
        workerPid = worker.pid?.toString() || '';
        workerUptime = worker.pm2_env?.pm_uptime ? Math.floor((Date.now() - worker.pm2_env.pm_uptime) / 1000) : 0;
      }
    } catch (e) {
      workerRunning = false;
    }

    const systemHealthy = guardianRunning && workerRunning;

    // Si el sistema no está saludable, ejecutar recuperación
    if (!systemHealthy) {
      console.log('[EnsureRunning] Sistema detenido detectado, iniciando recuperación...');
      console.log(`[EnsureRunning] Guardian: ${guardianRunning ? 'OK' : 'DETENIDO'}, Worker: ${workerRunning ? 'OK' : 'DETENIDO'}`);
      
      // Ejecutar post-checkpoint.sh de forma síncrona
      try {
        execSync(`cd ${PROJECT_DIR} && bash post-checkpoint.sh`, {
          encoding: 'utf8',
          timeout: 55000, // 55 segundos máximo
          stdio: 'pipe'
        });
        
        // Verificar después de la recuperación
        const pm2ListAfter = execSync(`timeout 5 ${PM2_BIN} jlist 2>/dev/null || echo "[]"`, { encoding: 'utf8', timeout: 6000 });
        const processesAfter = JSON.parse(pm2ListAfter);
        const workerAfter = processesAfter.find((p: any) => p.name === 'ringcentral-worker');
        const workerRunningAfter = workerAfter && workerAfter.pm2_env?.status === 'online';
        
        return NextResponse.json({
          status: 'recovered',
          message: 'Sistema recuperado exitosamente',
          timestamp: new Date().toISOString(),
          before: {
            guardian: guardianRunning,
            worker: workerRunning
          },
          after: {
            guardian: true, // post-checkpoint.sh inicia guardian
            worker: workerRunningAfter,
            workerPid: workerAfter?.pid
          }
        });
      } catch (recoveryError: any) {
        console.error('[EnsureRunning] Error en recuperación:', recoveryError.message);
        return NextResponse.json({
          status: 'recovery_failed',
          message: 'Error durante la recuperación',
          error: recoveryError.message,
          timestamp: new Date().toISOString()
        }, { status: 500 });
      }
    }

    // Sistema está saludable
    return NextResponse.json({
      status: 'healthy',
      message: 'Sistema funcionando correctamente',
      timestamp: new Date().toISOString(),
      guardian: {
        running: guardianRunning,
        pid: guardianPid
      },
      worker: {
        running: workerRunning,
        pid: workerPid,
        uptime: workerUptime
      }
    });

  } catch (error: any) {
    console.error('[EnsureRunning] Error:', error.message);
    return NextResponse.json({
      status: 'error',
      message: error.message,
      timestamp: new Date().toISOString()
    }, { status: 500 });
  }
}
