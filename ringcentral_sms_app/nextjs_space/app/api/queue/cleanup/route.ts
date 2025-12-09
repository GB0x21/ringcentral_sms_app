
import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Endpoint para limpiar y resetear mensajes atascados/fallidos
 * POST /api/queue/cleanup
 * 
 * Body:
 * {
 *   "action": "reset_stuck" | "retry_failed" | "clear_all_failed" | "reset_all"
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const { action } = await request.json();

    if (!action) {
      return NextResponse.json(
        { error: 'Acción requerida' },
        { status: 400 }
      );
    }

    let result;

    switch (action) {
      case 'reset_stuck':
        // Resetear mensajes atascados en "processing" por más de 5 minutos
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
        
        const stuckMessages = await prisma.queuedMessage.findMany({
          where: {
            status: 'processing',
            lastAttempt: {
              lt: fiveMinutesAgo
            }
          }
        });

        const resetStuck = await prisma.queuedMessage.updateMany({
          where: {
            status: 'processing',
            lastAttempt: {
              lt: fiveMinutesAgo
            }
          },
          data: {
            status: 'pending',
            lastAttempt: null,
            errorMessage: 'Reseteado manualmente desde UI'
          }
        });

        result = {
          action: 'reset_stuck',
          messagesReset: resetStuck.count,
          details: stuckMessages.map(m => ({
            id: m.id,
            lastAttempt: m.lastAttempt,
            retryCount: m.retryCount
          }))
        };
        break;

      case 'retry_failed':
        // Reintentar mensajes fallidos (resetear a pending)
        const failedMessages = await prisma.queuedMessage.findMany({
          where: {
            status: 'failed'
          },
          take: 100 // Limitar a 100 mensajes por vez
        });

        const resetFailed = await prisma.queuedMessage.updateMany({
          where: {
            status: 'failed'
          },
          data: {
            status: 'pending',
            retryCount: 0,
            errorMessage: 'Reintento manual desde UI',
            scheduledFor: new Date()
          }
        });

        result = {
          action: 'retry_failed',
          messagesReset: resetFailed.count,
          details: failedMessages.slice(0, 10).map(m => ({
            id: m.id,
            error: m.errorMessage,
            retryCount: m.retryCount
          }))
        };
        break;

      case 'clear_all_failed':
        // Eliminar todos los mensajes fallidos
        const deleteFailed = await prisma.queuedMessage.deleteMany({
          where: {
            status: 'failed'
          }
        });

        result = {
          action: 'clear_all_failed',
          messagesDeleted: deleteFailed.count
        };
        break;

      case 'reset_all':
        // Resetear TODOS los mensajes (processing y failed) a pending
        const resetAll = await prisma.queuedMessage.updateMany({
          where: {
            OR: [
              { status: 'processing' },
              { status: 'failed' }
            ]
          },
          data: {
            status: 'pending',
            retryCount: 0,
            errorMessage: 'Reseteo completo desde UI',
            lastAttempt: null,
            scheduledFor: new Date()
          }
        });

        result = {
          action: 'reset_all',
          messagesReset: resetAll.count
        };
        break;

      default:
        return NextResponse.json(
          { error: 'Acción no válida' },
          { status: 400 }
        );
    }

    // Obtener estado actualizado de la cola
    const stats = {
      pending: await prisma.queuedMessage.count({ where: { status: 'pending' } }),
      processing: await prisma.queuedMessage.count({ where: { status: 'processing' } }),
      completed: await prisma.queuedMessage.count({ where: { status: 'completed' } }),
      failed: await prisma.queuedMessage.count({ where: { status: 'failed' } })
    };

    return NextResponse.json({
      success: true,
      result,
      stats
    });

  } catch (error: any) {
    console.error('Error en cleanup:', error);
    return NextResponse.json(
      { error: error.message || 'Error desconocido' },
      { status: 500 }
    );
  }
}

/**
 * Obtener información sobre mensajes problemáticos
 * GET /api/queue/cleanup
 */
export async function GET() {
  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    // Mensajes atascados
    const stuck = await prisma.queuedMessage.count({
      where: {
        status: 'processing',
        lastAttempt: {
          lt: fiveMinutesAgo
        }
      }
    });

    // Mensajes fallidos
    const failed = await prisma.queuedMessage.count({
      where: {
        status: 'failed'
      }
    });

    // Últimos errores
    const recentErrors = await prisma.queuedMessage.findMany({
      where: {
        OR: [
          { status: 'failed' },
          {
            status: 'pending',
            retryCount: { gt: 0 }
          }
        ]
      },
      orderBy: {
        lastAttempt: 'desc'
      },
      take: 10,
      select: {
        id: true,
        status: true,
        errorMessage: true,
        retryCount: true,
        lastAttempt: true,
        contactId: true
      }
    });

    // Análisis de errores comunes
    const errorTypes: Record<string, number> = {};
    
    const allErrors = await prisma.queuedMessage.findMany({
      where: {
        errorMessage: {
          not: null
        }
      },
      select: {
        errorMessage: true
      },
      take: 100
    });

    allErrors.forEach(msg => {
      if (msg.errorMessage) {
        // Extraer tipo de error entre corchetes [type]
        const match = msg.errorMessage.match(/\[([^\]]+)\]/);
        const type = match ? match[1] : 'unknown';
        errorTypes[type] = (errorTypes[type] || 0) + 1;
      }
    });

    return NextResponse.json({
      stuck,
      failed,
      recentErrors,
      errorTypes,
      recommendations: {
        shouldResetStuck: stuck > 0,
        shouldRetryFailed: failed > 0 && failed < 100,
        shouldClearFailed: failed > 100
      }
    });

  } catch (error: any) {
    console.error('Error obteniendo info de cleanup:', error);
    return NextResponse.json(
      { error: error.message || 'Error desconocido' },
      { status: 500 }
    );
  }
}
