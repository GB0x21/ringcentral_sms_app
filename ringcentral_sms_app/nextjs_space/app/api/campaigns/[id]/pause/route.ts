
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// PUT /api/campaigns/[id]/pause - Pausar una campaña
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

    if (campaign.status !== 'sending' && campaign.status !== 'scheduled') {
      return NextResponse.json(
        { error: 'Solo se pueden pausar campañas que están enviando o programadas' },
        { status: 400 }
      );
    }

    // Actualizar el estado de la campaña
    const updatedCampaign = await prisma.campaign.update({
      where: { id: params.id },
      data: {
        status: 'paused',
        pausedAt: new Date()
      }
    });

    // Los mensajes con status 'pending' permanecen así, solo cambiamos el estado de la campaña
    // El worker respetará el estado 'paused' y no procesará estos mensajes

    return NextResponse.json({
      success: true,
      campaign: updatedCampaign
    });
  } catch (error: any) {
    console.error('Error pausing campaign:', error);
    return NextResponse.json(
      { error: 'Error al pausar campaña', details: error.message },
      { status: 500 }
    );
  }
}
