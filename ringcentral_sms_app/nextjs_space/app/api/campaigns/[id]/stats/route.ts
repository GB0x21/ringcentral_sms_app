
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// GET /api/campaigns/[id]/stats - Obtener estadísticas detalladas de una campaña
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const campaign = await prisma.campaign.findUnique({
      where: { id: params.id },
      include: {
        _count: {
          select: {
            messages: true,
            queuedMessages: true
          }
        }
      }
    });

    if (!campaign) {
      return NextResponse.json(
        { error: 'Campaña no encontrada' },
        { status: 404 }
      );
    }

    // Obtener estadísticas detalladas de mensajes
    const [sentCount, pendingCount, processingCount, failedCount, completedCount] = await Promise.all([
      prisma.message.count({
        where: { campaignId: params.id, status: 'sent' }
      }),
      prisma.queuedMessage.count({
        where: { campaignId: params.id, status: 'pending' }
      }),
      prisma.queuedMessage.count({
        where: { campaignId: params.id, status: 'processing' }
      }),
      prisma.queuedMessage.count({
        where: { campaignId: params.id, status: 'failed' }
      }),
      prisma.queuedMessage.count({
        where: { campaignId: params.id, status: 'completed' }
      })
    ]);

    // Calcular progreso
    const total = campaign.totalMessages;
    const processed = sentCount + failedCount;
    const remaining = pendingCount + processingCount;
    const progress = total > 0 ? ((processed / total) * 100).toFixed(2) : '0';

    // Calcular tiempo estimado (6 segundos por mensaje con rate limit de 10 MMS/minuto)
    const estimatedMinutes = Math.ceil((remaining * 6) / 60);
    const estimatedHours = Math.floor(estimatedMinutes / 60);
    const estimatedMinutesRemainder = estimatedMinutes % 60;

    let estimatedTimeString = '';
    if (estimatedHours > 0) {
      estimatedTimeString = `${estimatedHours}h ${estimatedMinutesRemainder}m`;
    } else {
      estimatedTimeString = `${estimatedMinutes}m`;
    }

    // Calcular tasa de éxito
    const successRate = processed > 0 
      ? ((sentCount / processed) * 100).toFixed(2)
      : '0';

    // Calcular velocidad de envío (mensajes por hora)
    let messagesPerHour = 0;
    if (campaign.startedAt) {
      const elapsedHours = (Date.now() - campaign.startedAt.getTime()) / (1000 * 60 * 60);
      if (elapsedHours > 0) {
        messagesPerHour = Math.round(processed / elapsedHours);
      }
    }

    return NextResponse.json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        type: campaign.type,
        startedAt: campaign.startedAt,
        completedAt: campaign.completedAt,
        pausedAt: campaign.pausedAt
      },
      stats: {
        total,
        sent: sentCount,
        pending: pendingCount,
        processing: processingCount,
        failed: failedCount,
        completed: completedCount,
        progress: `${progress}%`,
        successRate: `${successRate}%`,
        messagesPerHour
      },
      estimates: {
        remaining,
        estimatedTime: estimatedTimeString,
        estimatedMinutes
      }
    });
  } catch (error: any) {
    console.error('Error fetching campaign stats:', error);
    return NextResponse.json(
      { error: 'Error al obtener estadísticas', details: error.message },
      { status: 500 }
    );
  }
}
