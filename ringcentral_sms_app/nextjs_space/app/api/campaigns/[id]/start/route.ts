
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// PUT /api/campaigns/[id]/start - Iniciar una campaña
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

    if (campaign.status !== 'draft' && campaign.status !== 'scheduled') {
      return NextResponse.json(
        { error: 'Solo se pueden iniciar campañas en borrador o programadas' },
        { status: 400 }
      );
    }

    // Actualizar el estado de la campaña
    const updatedCampaign = await prisma.campaign.update({
      where: { id: params.id },
      data: {
        status: 'sending',
        startedAt: new Date()
      }
    });

    return NextResponse.json({
      success: true,
      campaign: updatedCampaign
    });
  } catch (error: any) {
    console.error('Error starting campaign:', error);
    return NextResponse.json(
      { error: 'Error al iniciar campaña', details: error.message },
      { status: 500 }
    );
  }
}
