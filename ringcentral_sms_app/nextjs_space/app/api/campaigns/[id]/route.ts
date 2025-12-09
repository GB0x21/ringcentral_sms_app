
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// GET /api/campaigns/[id] - Obtener una campaña específica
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
            queuedMessages: {
              where: { status: 'pending' }
            },
            messages: true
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

    // Calcular estadísticas en tiempo real
    const stats = await prisma.queuedMessage.groupBy({
      by: ['status'],
      where: { campaignId: params.id },
      _count: true
    });

    const statsMap = stats.reduce((acc: any, curr: any) => {
      acc[curr.status] = curr._count;
      return acc;
    }, {});

    return NextResponse.json({
      campaign: {
        ...campaign,
        stats: statsMap
      }
    });
  } catch (error: any) {
    console.error('Error fetching campaign:', error);
    return NextResponse.json(
      { error: 'Error al obtener campaña', details: error.message },
      { status: 500 }
    );
  }
}

// DELETE /api/campaigns/[id] - Eliminar una campaña
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const campaign = await prisma.campaign.findUnique({
      where: { id: params.id }
    });

    if (!campaign) {
      return NextResponse.json(
        { error: 'Campaña no encontrada' },
        { status: 404 }
      );
    }

    // No permitir eliminar campañas en proceso de envío
    if (campaign.status === 'sending') {
      return NextResponse.json(
        { error: 'No se puede eliminar una campaña que está enviando. Paúsala primero.' },
        { status: 400 }
      );
    }

    // Eliminar mensajes pendientes
    await prisma.queuedMessage.deleteMany({
      where: { campaignId: params.id, status: 'pending' }
    });

    // Eliminar la campaña
    await prisma.campaign.delete({
      where: { id: params.id }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting campaign:', error);
    return NextResponse.json(
      { error: 'Error al eliminar campaña', details: error.message },
      { status: 500 }
    );
  }
}
