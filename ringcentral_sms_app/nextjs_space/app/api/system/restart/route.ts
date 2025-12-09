import { NextResponse } from 'next/server';
import { execSync } from 'child_process';
import { promisify } from 'util';
import { exec } from 'child_process';
import { logInfo, logError, logSuccess } from '@/lib/operation-logger';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Permitir 60 segundos para la ejecución

export async function POST() {
  try {
    console.log('[API] 🔄 POST /api/system/restart - Verificando entorno...');
    
    // Detectar si estamos en producción (entorno desplegado de Abacus.AI)
    // En producción, el cwd incluye ".build/standalone" y no tenemos acceso a scripts externos
    const currentDir = process.cwd();
    const isProduction = currentDir.includes('.build/standalone') || 
                         currentDir.includes('/run/root/app');
    
    console.log('[API] Directorio actual:', currentDir);
    console.log('[API] ¿Es producción?:', isProduction);
    
    if (isProduction) {
      // En producción, no podemos ejecutar scripts del servidor
      console.log('[API] ⚠️ Entorno de producción detectado - reinicio manual requerido');
      
      await logInfo('system', 'system_restart_manual_required', 
        'Reinicio manual requerido en entorno de producción', 
        { currentDir });
      
      return NextResponse.json({
        success: false,
        requiresManualRestart: true,
        message: 'El reinicio del worker debe hacerse manualmente en el servidor',
        instructions: {
          step1: 'Conectarse al servidor vía SSH: ssh ubuntu@txt42.abacusai.app',
          step2: 'Navegar al directorio: cd /home/ubuntu/ringcentral_sms_app',
          step3: 'Ejecutar el script: bash post-checkpoint.sh',
          step4: 'Verificar el estado: pm2 status',
          note: 'El worker se reiniciará automáticamente después de unos segundos'
        },
        environment: {
          currentDir,
          isProduction,
          note: 'El sistema de archivos en producción es aislado y no permite la ejecución de scripts externos'
        }
      });
    }
    
    // Registrar inicio de reinicio (solo en desarrollo)
    await logInfo('system', 'system_restart_initiated', 'Reinicio del sistema iniciado por el usuario');
    
    // Detectar la ruta del proyecto automáticamente
    const path = require('path');
    const projectPath = path.resolve(process.cwd(), '..');
    const scriptPath = path.join(projectPath, 'post-checkpoint.sh');
    const logPath = '/tmp/restart-output.log';
    
    console.log('[API] Configuración:', { projectPath, scriptPath, logPath });
    
    // Limpiar log anterior
    try {
      const fs = require('fs');
      fs.writeFileSync(logPath, `=== REINICIO INICIADO ${new Date().toISOString()} ===\n`);
      console.log('[API] ✅ Log limpiado');
    } catch (err) {
      console.error('[API] Error limpiando log:', err);
    }
    
    // Ejecutar el script de manera SÍNCRONA para garantizar que se ejecuta
    console.log('[API] 🚀 Ejecutando script de reinicio...');
    try {
      const output = execSync(
        `bash ${scriptPath}`,
        {
          cwd: projectPath, // Usar cwd en lugar de cd en el comando
          env: {
            ...process.env,
            PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin'
          },
          timeout: 50000, // 50 segundos timeout
          encoding: 'utf8',
          shell: '/bin/bash'
        }
      );
      
      console.log('[API] ✅ Script ejecutado exitosamente');
      console.log('[API] OUTPUT:', output.substring(0, 500)); // Primeros 500 caracteres
      
      // Guardar logs completos
      try {
        const fs = require('fs');
        fs.appendFileSync(logPath, `\n${output}\n`);
      } catch (e) {
        console.error('[API] Error guardando logs:', e);
      }
      
      // Registrar éxito
      await logSuccess('system', 'system_restart_completed', 'Sistema reiniciado exitosamente', {
        outputPreview: output.substring(0, 500),
      });
      
      // Respuesta exitosa al usuario
      console.log('[API] ✅ Respuesta enviada al cliente');
      return NextResponse.json({
        success: true,
        message: 'Sistema reiniciado exitosamente con supervisor',
        note: 'El worker está siendo gestionado por supervisor.js. Verificando estado...',
        logPath: logPath,
        output: output.substring(0, 1000) // Primeros 1000 caracteres del output
      });
    } catch (execError: any) {
      console.error('[API] ❌ Error ejecutando script:', execError);
      console.error('[API] STDERR:', execError.stderr);
      console.error('[API] STDOUT:', execError.stdout);
      
      // Guardar error en log
      try {
        const fs = require('fs');
        fs.appendFileSync(logPath, `\nERROR: ${execError.message}\nSTDERR: ${execError.stderr || 'N/A'}\nSTDOUT: ${execError.stdout || 'N/A'}\n`);
      } catch (e) {
        console.error('[API] Error guardando error en log:', e);
      }
      
      // Registrar error
      await logError('system', 'system_restart_failed', 'Error al ejecutar el script de reinicio', {
        error: execError.message,
        stderr: execError.stderr,
        stdout: execError.stdout,
      });
      
      return NextResponse.json({
        success: false,
        message: 'Error ejecutando el script de reinicio',
        error: execError.message,
        stderr: execError.stderr,
        stdout: execError.stdout
      }, { status: 500 });
    }
  } catch (error: any) {
    console.error('[API] ❌ Error general iniciando reinicio:', error);
    
    // Registrar error general
    await logError('system', 'system_restart_error', 'Error general al iniciar el reinicio', {
      error: error.message,
      stack: error.stack,
    });
    
    return NextResponse.json({
      success: false,
      message: 'Error al iniciar el reinicio del sistema',
      error: error.message
    }, { status: 500 });
  }
}

// Endpoint para verificar el estado del supervisor y worker
export async function GET() {
  try {
    console.log('[API] 📊 GET /api/system/restart - Verificando estado del supervisor...');
    
    const fs = require('fs');
    const supervisorPidFile = '/tmp/ringcentral-supervisor.pid';
    const workerPidFile = '/tmp/ringcentral-worker.pid';
    
    let supervisorStatus: { running: boolean; pid: number | null } = { running: false, pid: null };
    let workerStatus: { running: boolean; pid: number | null } = { running: false, pid: null };
    
    // Verificar supervisor
    if (fs.existsSync(supervisorPidFile)) {
      try {
        const supervisorPid = parseInt(fs.readFileSync(supervisorPidFile, 'utf8').trim());
        // Verificar si el proceso existe
        const { stdout } = await execAsync(`ps -p ${supervisorPid} -o comm=`, { timeout: 2000 });
        if (stdout.trim()) {
          supervisorStatus = { running: true, pid: supervisorPid };
        }
      } catch (err) {
        console.log('[API] Supervisor no está corriendo');
      }
    }
    
    // Verificar worker
    if (fs.existsSync(workerPidFile)) {
      try {
        const workerPid = parseInt(fs.readFileSync(workerPidFile, 'utf8').trim());
        // Verificar si el proceso existe
        const { stdout } = await execAsync(`ps -p ${workerPid} -o comm=`, { timeout: 2000 });
        if (stdout.trim()) {
          workerStatus = { running: true, pid: workerPid };
        }
      } catch (err) {
        console.log('[API] Worker no está corriendo');
      }
    }
    
    const isReady = supervisorStatus.running && workerStatus.running;
    
    const response = {
      ready: isReady,
      supervisor: {
        status: supervisorStatus.running ? 'online' : 'stopped',
        pid: supervisorStatus.pid
      },
      worker: {
        status: workerStatus.running ? 'online' : 'stopped',
        pid: workerStatus.pid
      },
      managed_by: 'supervisor',
      timestamp: new Date().toISOString()
    };
    
    console.log('[API] Estado:', response);
    return NextResponse.json(response);
  } catch (error: any) {
    console.error('[API] ❌ Error verificando estado:', error);
    return NextResponse.json({
      ready: false,
      error: error.message,
      supervisor: { status: 'error', pid: null },
      worker: { status: 'error', pid: null },
      managed_by: 'supervisor',
      timestamp: new Date().toISOString()
    });
  }
}
