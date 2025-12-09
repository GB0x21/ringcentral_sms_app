
import { NextRequest, NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';
import { PrismaClient } from '@prisma/client';

export const dynamic = 'force-dynamic';

const prisma = new PrismaClient();

export async function GET(request: NextRequest) {
  try {
    const service = getRingCentralService();
    
    // Ver estado del worker
    const status = service.getQueueStatus();
    
    // Ver primer mensaje pendiente
    const now = new Date();
    const nextMsg = await prisma.queuedMessage.findFirst({
      where: {
        status: 'pending',
        scheduledFor: { lte: now }
      },
      orderBy: [
        { priority: 'desc' },
        { scheduledFor: 'asc' }
      ],
      include: {
        contact: true,
        campaign: true
      }
    });
    
    // Contar mensajes por estado
    const counts = await prisma.queuedMessage.groupBy({
      by: ['status'],
      _count: true
    });
    
    return NextResponse.json({
      workerStatus: status,
      nextMessageToProcess: nextMsg ? {
        id: nextMsg.id,
        phone: nextMsg.contact.phone,
        scheduledFor: nextMsg.scheduledFor,
        priority: nextMsg.priority,
        campaignId: nextMsg.campaignId,
        campaignStatus: nextMsg.campaign?.status
      } : null,
      messageCounts: counts.reduce((acc, c) => ({...acc, [c.status]: c._count}), {}),
      currentTime: now
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message, stack: error.stack },
      { status: 500 }
    );
  } finally {
    await prisma.$disconnect();
  }
}
