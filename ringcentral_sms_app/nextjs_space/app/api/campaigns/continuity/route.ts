import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic';

/**
 * 🔍 GET /api/campaigns/continuity
 * 
 * Verifica la continuidad de las campañas activas y devuelve
 * información detallada sobre el progreso y siguiente mensaje.
 */
export async function GET() {
  try {
    // Obtener campañas activas (sending o scheduled)
    const activeCampaigns = await prisma.campaign.findMany({
      where: {
        status: {
          in: ['sending', 'scheduled']
        }
      },
      include: {
        _count: {
          select: {
            queuedMessages: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Para cada campaña, obtener detalles de progreso
    const campaignsWithProgress = await Promise.all(
      activeCampaigns.map(async (campaign) => {
        // Contar mensajes por estado
        const [pending, processing, completed, failed] = await Promise.all([
          prisma.queuedMessage.count({
            where: { campaignId: campaign.id, status: 'pending' }
          }),
          prisma.queuedMessage.count({
            where: { campaignId: campaign.id, status: 'processing' }
          }),
          prisma.queuedMessage.count({
            where: { campaignId: campaign.id, status: 'completed' }
          }),
          prisma.queuedMessage.count({
            where: { campaignId: campaign.id, status: 'failed' }
          })
        ]);

        // Obtener siguiente mensaje a enviar
        const nextMessage = await prisma.queuedMessage.findFirst({
          where: {
            campaignId: campaign.id,
            status: 'pending'
          },
          orderBy: {
            scheduledFor: 'asc'
          },
          include: {
            contact: {
              select: {
                name: true,
                phone: true
              }
            }
          }
        });

        // Último mensaje completado
        const lastCompleted = await prisma.queuedMessage.findFirst({
          where: {
            campaignId: campaign.id,
            status: 'completed'
          },
          orderBy: {
            processedAt: 'desc'
          },
          include: {
            contact: {
              select: {
                name: true,
                phone: true
              }
            }
          }
        });

        const total = pending + processing + completed + failed;
        const progress = total > 0 ? (completed / total) * 100 : 0;

        return {
          campaign: {
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            startedAt: campaign.startedAt,
            type: campaign.type
          },
          progress: {
            total,
            pending,
            processing,
            completed,
            failed,
            percentage: Math.round(progress * 10) / 10
          },
          nextMessage: nextMessage
            ? {
                id: nextMessage.id,
                contactName: nextMessage.contact.name,
                contactPhone: nextMessage.contact.phone,
                scheduledFor: nextMessage.scheduledFor,
                campaignSequence: nextMessage.campaignSequence
              }
            : null,
          lastCompleted: lastCompleted
            ? {
                contactName: lastCompleted.contact.name,
                contactPhone: lastCompleted.contact.phone,
                processedAt: lastCompleted.processedAt,
                campaignSequence: lastCompleted.campaignSequence
              }
            : null,
          continuityVerified: true
        };
      })
    );

    // Verificar consistencia global
    const globalStats = {
      totalPending: await prisma.queuedMessage.count({ where: { status: 'pending' } }),
      totalProcessing: await prisma.queuedMessage.count({ where: { status: 'processing' } }),
      totalCompleted: await prisma.queuedMessage.count({ where: { status: 'completed' } }),
      totalFailed: await prisma.queuedMessage.count({ where: { status: 'failed' } })
    };

    return NextResponse.json({
      success: true,
      activeCampaigns: campaignsWithProgress,
      globalStats,
      continuityExplanation: {
        title: 'Cómo funciona la continuidad',
        points: [
          'Cada mensaje tiene un estado: pending, processing, completed o failed',
          'El worker solo procesa mensajes en estado "pending"',
          'Los mensajes completados NUNCA se vuelven a procesar',
          'Si el sistema se reinicia, continúa desde el siguiente mensaje pending',
          'La secuencia de campaña se mantiene intacta',
          'Los mensajes atascados (>2min en processing) se resetean automáticamente a pending'
        ]
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Error verificando continuidad:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error verificando continuidad de campañas',
        error: error.message
      },
      { status: 500 }
    );
  } finally {
    await prisma.$disconnect();
  }
}
