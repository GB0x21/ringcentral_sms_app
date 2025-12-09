
'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { RefreshCw, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function SystemRestartButton() {
  const [isRestarting, setIsRestarting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'executing' | 'checking' | 'ready' | 'error'>('idle');
  const [checkCount, setCheckCount] = useState(0);

  // Verificar estado del sistema periódicamente cuando está reiniciando
  useEffect(() => {
    if (!isRestarting || status !== 'checking') return;

    let checkInterval: NodeJS.Timeout | null = null;
    let timeoutTimer: NodeJS.Timeout | null = null;
    let checkCounter = 0;

    // Función para limpiar todos los timers
    const cleanup = () => {
      if (checkInterval) clearInterval(checkInterval);
      if (timeoutTimer) clearTimeout(timeoutTimer);
    };

    // Función para verificar el estado
    const checkStatus = async () => {
      try {
        checkCounter++;
        console.log(`[Restart] Verificación #${checkCounter}`);
        
        const response = await fetch('/api/system/restart');
        
        if (!response.ok) {
          console.error('[Restart] Error en respuesta:', response.status);
          setCheckCount(checkCounter);
          return;
        }
        
        const data = await response.json();
        console.log('[Restart] Estado:', data);

        if (data.ready) {
          console.log('[Restart] ✅ Sistema listo!');
          cleanup();
          setStatus('ready');
          setIsRestarting(false);
          setCheckCount(0);
          toast.success('✅ Sistema Listo', {
            description: 'El worker está online y procesando mensajes',
            duration: 5000,
          });
        } else {
          setCheckCount(checkCounter);
        }
      } catch (error) {
        console.error('[Restart] Error verificando estado:', error);
        setCheckCount(checkCounter);
      }
    };

    // Timeout de seguridad (30 segundos - el script ya debería haber terminado)
    timeoutTimer = setTimeout(() => {
      console.error('[Restart] ❌ Timeout de verificación alcanzado después de 30s');
      cleanup();
      setStatus('error');
      setIsRestarting(false);
      setCheckCount(0);
      toast.error('Worker no detectado', {
        description: 'El script se ejecutó pero el worker no responde. Verifica: pm2 status',
        duration: 10000,
      });
    }, 30000); // 30 segundos timeout

    // Empezar a verificar inmediatamente (el script ya se ejecutó)
    console.log('[Restart] Iniciando verificaciones inmediatas...');
    checkStatus(); // Primera verificación inmediata
    checkInterval = setInterval(checkStatus, 3000); // Verificar cada 3 segundos

    // Cleanup al desmontar
    return () => {
      cleanup();
    };
  }, [isRestarting, status]);

  const handleRestart = async () => {
    console.log('[Restart] 🔄 Iniciando reinicio...');
    setIsRestarting(true);
    setStatus('executing'); // Primero: ejecutando script
    setCheckCount(0);
    
    try {
      // Ejecutar reinicio - el POST ahora es SÍNCRONO y espera a que el script termine
      console.log('[Restart] Enviando POST a /api/system/restart...');
      console.log('[Restart] ⏳ Esto puede tomar hasta 50 segundos...');
      
      toast.info('🔄 Ejecutando Reinicio', {
        description: 'Reiniciando sistema... Esto puede tomar hasta 1 minuto.',
        duration: 60000, // 60 segundos
      });
      
      const response = await fetch('/api/system/restart', {
        method: 'POST',
        // Sin timeout en el fetch, dejamos que el servidor maneje el timeout
      });

      console.log('[Restart] Respuesta recibida:', response.status);
      const data = await response.json();
      console.log('[Restart] Data:', data);

      if (data.requiresManualRestart) {
        // Caso especial: reinicio manual requerido (producción)
        console.log('[Restart] ⚠️ Reinicio manual requerido');
        console.log('[Restart] Instrucciones:', data.instructions);
        console.log('[Restart] Entorno:', data.environment);
        
        setStatus('error');
        setIsRestarting(false);
        setCheckCount(0);
        
        // Crear texto de instrucciones mejor formateado
        const instructions = data.instructions || {};
        const instructionsHtml = (
          <div className="space-y-2 text-sm">
            <p className="font-medium text-yellow-700 dark:text-yellow-400">
              ⚠️ {data.message}
            </p>
            <div className="bg-gray-900 text-gray-100 p-3 rounded-md font-mono text-xs space-y-2">
              {instructions.step1 && <div>1️⃣ {instructions.step1}</div>}
              {instructions.step2 && <div>2️⃣ {instructions.step2}</div>}
              {instructions.step3 && <div>3️⃣ {instructions.step3}</div>}
              {instructions.step4 && <div>4️⃣ {instructions.step4}</div>}
              {instructions.note && (
                <div className="mt-2 pt-2 border-t border-gray-700 text-gray-400">
                  💡 {instructions.note}
                </div>
              )}
            </div>
            {data.environment?.note && (
              <p className="text-xs text-muted-foreground mt-2">
                {data.environment.note}
              </p>
            )}
          </div>
        );
        
        toast.warning('🔧 Reinicio Manual Requerido', {
          description: instructionsHtml,
          duration: 30000, // 30 segundos para leer las instrucciones
        });
      } else if (data.success) {
        console.log('[Restart] ✅ Reinicio completado exitosamente');
        console.log('[Restart] Output del script:', data.output);
        
        toast.success('✅ Reinicio Completado', {
          description: 'El worker ha sido reiniciado. Verificando estado...',
          duration: 5000,
        });
        
        // Cambiar a estado 'checking' para empezar las verificaciones
        setStatus('checking');
      } else {
        console.error('[Restart] ❌ Error en respuesta:', data);
        console.error('[Restart] Error:', data.error);
        console.error('[Restart] STDERR:', data.stderr);
        console.error('[Restart] STDOUT:', data.stdout);
        
        setStatus('error');
        setIsRestarting(false);
        setCheckCount(0);
        
        toast.error('Error al ejecutar reinicio', {
          description: data.message || data.error || 'Verifica los logs en /tmp/restart-output.log',
          duration: 10000,
        });
      }
    } catch (error: any) {
      console.error('[Restart] ❌ Error en handleRestart:', error);
      setStatus('error');
      setIsRestarting(false);
      setCheckCount(0);
      toast.error('Error de conexión', {
        description: 'No se pudo conectar con el servidor',
        duration: 5000,
      });
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={isRestarting}
          className="gap-2"
        >
          {status === 'executing' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Ejecutando...
            </>
          ) : status === 'checking' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {checkCount === 0 ? 'Verificando...' : `Verificando... (${checkCount * 3}s)`}
            </>
          ) : status === 'ready' ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Worker Online
            </>
          ) : status === 'error' ? (
            <>
              <XCircle className="h-4 w-4 text-red-500" />
              Reiniciar Worker
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              Reiniciar Worker
            </>
          )}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Reiniciar el sistema?</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <p>
              Este comando ejecutará el script <code className="bg-muted px-1 rounded">post-checkpoint.sh</code> que:
            </p>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li>Reinstalará las dependencias del worker</li>
              <li>Reiniciará el worker y el monitor con PM2</li>
              <li>Verificará que todo funcione correctamente</li>
            </ul>
            <p className="mt-3 text-sm">
              <strong>Úsalo después de cada deploy/checkpoint</strong> o cuando el worker no procese mensajes.
            </p>
            <div className="mt-3 p-3 bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-800 rounded-lg">
              <p className="text-sm text-yellow-800 dark:text-yellow-200">
                <strong>⚠️ Nota:</strong> En el entorno de producción desplegado, el reinicio debe hacerse 
                manualmente en el servidor. Se mostrarán las instrucciones si es necesario.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              El proceso toma aproximadamente 40-60 segundos. Se verificará automáticamente el estado.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isRestarting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleRestart} disabled={isRestarting}>
            {status === 'executing' ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Ejecutando...
              </>
            ) : status === 'checking' ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {checkCount === 0 ? 'Verificando...' : `Verificando... (${checkCount * 3}s)`}
              </>
            ) : (
              'Reiniciar Sistema'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
