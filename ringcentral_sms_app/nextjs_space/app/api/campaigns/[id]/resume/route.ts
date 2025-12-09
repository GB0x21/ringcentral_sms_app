
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// PUT /api/campaigns/[id]/resume - Reanudar una campaña
export async function PUT(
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

    if (campaign.status !== 'paused' && campaign.status !== 'draft') {
      return NextResponse.json(
        { error: 'Solo se pueden reanudar campañas pausadas o en borrador' },
        { status: 400 }
      );
    }

    // Verificar si hay mensajes pendientes
    const pendingCount = await prisma.queuedMessage.count({
      where: {
        campaignId: params.id,
        status: 'pending'
      }
    });

    if (pendingCount === 0) {
      return NextResponse.json(
        { error: 'No hay mensajes pendientes en esta campaña' },
        { status: 400 }
      );
    }

    // Actualizar el estado de la campaña
    const updatedCampaign = await prisma.campaign.update({
      where: { id: params.id },
      data: {
        status: 'sending',
        startedAt: campaign.startedAt || new Date(),
        pausedAt: null
      }
    });

    // El worker automáticamente comenzará a procesar los mensajes pendientes

    return NextResponse.json({
      success: true,
      campaign: updatedCampaign,
      pendingMessages: pendingCount
    });
  } catch (error: any) {
    console.error('Error resuming campaign:', error);
    return NextResponse.json(
      { error: 'Error al reanudar campaña', details: error.message },
      { status: 500 }
    );
  }
}
