import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Detectar si estamos en producción
const isProduction = process.cwd().includes('/opt/hostedapp/');

/**
 * 🎮 POST /api/worker/control
 * 
 * Controla el worker independiente de PM2.
 * 
 * Acciones disponibles:
 * - 'resume': Reanuda el envío de mensajes (limpia estado de pausa)
 * - 'restart': Reinicia completamente el worker
 * - 'status': Obtén estado detallado del worker
 */
export async function POST(request: NextRequest) {
  try {
    const { action } = await request.json();
    
    console.log(`[Worker Control] Acción solicitada: ${action}`);
    
    switch (action) {
      case 'resume': {
        // Verificar si hay mensajes atascados y resetearlos
        const twoMinutesAgo = new Date(Date.now() - 120000);
        
        // Resetear mensajes en processing > 2 minutos
        const stuckMessages = await prisma.queuedMessage.findMany({
          where: {
            status: 'processing',
            lastAttempt: {
              lt: twoMinutesAgo
            }
          }
        });
        
        if (stuckMessages.length > 0) {
          console.log(`[Worker Control] Reseteando ${stuckMessages.length} mensajes atascados`);
          
          await prisma.queuedMessage.updateMany({
            where: {
              status: 'processing',
              lastAttempt: {
                lt: twoMinutesAgo
              }
            },
            data: {
              status: 'pending',
              lastAttempt: null,
              errorMessage: 'Reseteado manualmente desde UI'
            }
          });
        }
        
        // Obtener stats actuales
        const [pending, processing, completed, failed] = await Promise.all([
          prisma.queuedMessage.count({ where: { status: 'pending' } }),
          prisma.queuedMessage.count({ where: { status: 'processing' } }),
          prisma.queuedMessage.count({ where: { status: 'completed' } }),
          prisma.queuedMessage.count({ where: { status: 'failed' } })
        ]);
        
        // En producción, no intentamos controlar PM2
        const workerStatus = isProduction ? 'managed_externally' : 'unknown';
        
        return NextResponse.json({
          success: true,
          message: 'Envío reanudado',
          stuckMessagesReset: stuckMessages.length,
          queue: {
            pending,
            processing,
            completed,
            failed
          },
          workerStatus,
          timestamp: new Date().toISOString()
        });
      }
      
      case 'restart': {
        // En producción, redirigir al usuario a usar el botón de reinicio del sistema
        if (isProduction) {
          return NextResponse.json({
            success: false,
            message: 'En producción, use el botón de "Reiniciar Sistema" en el header',
            requiresSystemRestart: true
          }, { status: 400 });
        }
        
        return NextResponse.json({
          success: false,
          message: 'Reinicio de worker no disponible en este entorno',
          suggestion: 'Use el script manual: bash post-checkpoint.sh'
        }, { status: 501 });
      }
      
      case 'status': {
        // Obtener estado completo
        const [pending, processing, completed, failed] = await Promise.all([
          prisma.queuedMessage.count({ where: { status: 'pending' } }),
          prisma.queuedMessage.count({ where: { status: 'processing' } }),
          prisma.queuedMessage.count({ where: { status: 'completed' } }),
          prisma.queuedMessage.count({ where: { status: 'failed' } })
        ]);
        
        // En producción, inferimos el estado del worker basado en la actividad de la cola
        const workerStatus = isProduction 
          ? (processing > 0 ? 'online' : 'idle')
          : 'unknown';
        
        const workerUptime = 0; // No disponible en producción
        const workerMemoryMB = 0; // No disponible en producción
        
        return NextResponse.json({
          success: true,
          queue: {
            pending,
            processing,
            completed,
            failed,
            total: pending + processing + completed + failed
          },
          worker: {
            status: workerStatus,
            uptimeSeconds: workerUptime,
            memoryMB: workerMemoryMB
          },
          timestamp: new Date().toISOString()
        });
      }
      
      default:
        return NextResponse.json(
          { success: false, message: 'Acción no válida' },
          { status: 400 }
        );
    }
    
  } catch (error: any) {
    console.error('[Worker Control] Error:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error interno del servidor',
        error: error.message
      },
      { status: 500 }
    );
  } finally {
    await prisma.$disconnect();
  }
}
