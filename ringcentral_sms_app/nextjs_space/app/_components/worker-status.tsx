'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Play, Pause, RotateCw, Activity, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface WorkerStatus {
  queue: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    total: number;
  };
  worker: {
    status: string;
    uptimeSeconds: number;
    memoryMB: number;
  };
}

export function WorkerStatus() {
  const [status, setStatus] = useState<WorkerStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const fetchStatus = async () => {
    try {
      const response = await fetch('/api/worker/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status' })
      });
      
      if (!response.ok) throw new Error('Error obteniendo estado');
      
      const data = await response.json();
      if (data.success) {
        setStatus(data);
      }
    } catch (error) {
      console.error('Error fetching worker status:', error);
    }
  };

  const handleResume = async () => {
    setResuming(true);
    try {
      const response = await fetch('/api/worker/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resume' })
      });
      
      if (!response.ok) throw new Error('Error reanudando envío');
      
      const data = await response.json();
      
      if (data.success) {
        toast.success('✅ Envío reanudado', {
          description: data.stuckMessagesReset > 0 
            ? `${data.stuckMessagesReset} mensaje(s) atascado(s) reseteado(s)`
            : 'Sistema listo para procesar mensajes'
        });
        
        // Refrescar estado
        await fetchStatus();
      }
    } catch (error: any) {
      toast.error('❌ Error', {
        description: error.message || 'No se pudo reanudar el envío'
      });
    } finally {
      setResuming(false);
    }
  };

  const handleRestart = async () => {
    setRestarting(true);
    try {
      const response = await fetch('/api/worker/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restart' })
      });
      
      if (!response.ok) throw new Error('Error reiniciando worker');
      
      const data = await response.json();
      
      if (data.success) {
        toast.success('✅ Worker reiniciado', {
          description: 'El sistema se ha reiniciado correctamente'
        });
        
        // Refrescar estado
        await fetchStatus();
      }
    } catch (error: any) {
      toast.error('❌ Error', {
        description: error.message || 'No se pudo reiniciar el worker'
      });
    } finally {
      setRestarting(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    
    // Refrescar cada 10 segundos
    const interval = setInterval(fetchStatus, 10000);
    
    return () => clearInterval(interval);
  }, []);

  if (!status) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Activity className="h-4 w-4 animate-spin" />
          <span className="text-sm">Cargando estado...</span>
        </div>
      </Card>
    );
  }

  const isWorkerOnline = status.worker.status === 'online';
  const hasPendingMessages = status.queue.pending > 0;
  const uptimeHours = Math.floor(status.worker.uptimeSeconds / 3600);
  const uptimeMinutes = Math.floor((status.worker.uptimeSeconds % 3600) / 60);

  return (
    <Card className="p-6">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">Estado del Sistema</h3>
            <p className="text-sm text-muted-foreground">
              Control de envío de mensajes
            </p>
          </div>
          
          <Badge 
            variant={isWorkerOnline ? 'default' : 'destructive'}
            className="flex items-center gap-2"
          >
            {isWorkerOnline ? (
              <>
                <Activity className="h-3 w-3" />
                En línea
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3" />
                Detenido
              </>
            )}
          </Badge>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              Pendientes
            </div>
            <p className="text-2xl font-bold text-orange-600">
              {status.queue.pending.toLocaleString()}
            </p>
          </div>
          
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Activity className="h-4 w-4" />
              Procesando
            </div>
            <p className="text-2xl font-bold text-blue-600">
              {status.queue.processing}
            </p>
          </div>
          
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="h-4 w-4" />
              Completados
            </div>
            <p className="text-2xl font-bold text-green-600">
              {status.queue.completed.toLocaleString()}
            </p>
          </div>
          
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <XCircle className="h-4 w-4" />
              Fallidos
            </div>
            <p className="text-2xl font-bold text-red-600">
              {status.queue.failed}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        {status.queue.total > 0 && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Progreso total</span>
              <span>
                {Math.round((status.queue.completed / status.queue.total) * 100)}%
              </span>
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div 
                className="h-full bg-green-600 transition-all duration-500"
                style={{ 
                  width: `${(status.queue.completed / status.queue.total) * 100}%` 
                }}
              />
            </div>
          </div>
        )}

        {/* System Info */}
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            <span>
              Uptime: {uptimeHours}h {uptimeMinutes}m
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            <span>
              Memoria: {status.worker.memoryMB} MB
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3">
          {/* Botón principal: Reanudar Envío */}
          {hasPendingMessages && (
            <Button 
              onClick={handleResume}
              disabled={resuming}
              size="lg"
              className="flex-1 min-w-[200px]"
            >
              {resuming ? (
                <>
                  <Activity className="mr-2 h-5 w-5 animate-spin" />
                  Reanudando...
                </>
              ) : (
                <>
                  <Play className="mr-2 h-5 w-5" />
                  Reanudar Envío
                </>
              )}
            </Button>
          )}
          
          {/* Botón secundario: Reiniciar Worker */}
          <Button 
            onClick={handleRestart}
            disabled={restarting}
            variant="outline"
            size="lg"
          >
            {restarting ? (
              <>
                <Activity className="mr-2 h-5 w-5 animate-spin" />
                Reiniciando...
              </>
            ) : (
              <>
                <RotateCw className="mr-2 h-5 w-5" />
                Reiniciar Worker
              </>
            )}
          </Button>
        </div>

        {/* Información adicional */}
        {hasPendingMessages && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900">
              📌 <strong>Continuidad garantizada:</strong> El sistema continuará 
              enviando desde el último mensaje procesado. Los mensajes ya enviados 
              NO se volverán a enviar.
            </p>
          </div>
        )}

        {!isWorkerOnline && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-sm text-red-900">
              ⚠️ <strong>Worker detenido:</strong> El sistema no está procesando 
              mensajes. Usa el botón "Reiniciar Worker" para activarlo.
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
