
import { NextResponse } from 'next/server'
import { getRingCentralService } from '@/lib/ringcentral'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"

const prisma = new PrismaClient()

export async function GET() {
  try {
    const ringCentralService = getRingCentralService()
    
    // Obtener estado del worker
    const status = await ringCentralService.getQueueStatus()
    
    // Obtener últimos mensajes procesados (últimos 10)
    const recentMessages = await prisma.queuedMessage.findMany({
      take: 10,
      orderBy: { processedAt: 'desc' },
      where: {
        status: {
          in: ['completed', 'failed']
        }
      },
      include: {
        contact: {
          select: {
            name: true,
            phone: true
          }
        }
      }
    })
    
    // Obtener mensajes que están fallando (para debugging)
    const failedMessages = await prisma.queuedMessage.findMany({
      where: {
        status: 'failed'
      },
      take: 5,
      orderBy: { processedAt: 'desc' },
      include: {
        contact: {
          select: {
            name: true,
            phone: true
          }
        }
      }
    })
    
    // Obtener próximo mensaje a procesar
    const nextMessage = await prisma.queuedMessage.findFirst({
      where: {
        status: 'pending',
        scheduledFor: {
          lte: new Date()
        }
      },
      orderBy: [
        { priority: 'desc' },
        { scheduledFor: 'asc' }
      ],
      include: {
        contact: {
          select: {
            name: true,
            phone: true
          }
        }
      }
    })
    
    return NextResponse.json({
      status,
      recentMessages: recentMessages.map(msg => ({
        id: msg.id,
        contactName: msg.contact?.name,
        contactPhone: msg.contact?.phone,
        status: msg.status,
        type: msg.type,
        retryCount: msg.retryCount,
        errorMessage: msg.errorMessage,
        processedAt: msg.processedAt,
        createdAt: msg.createdAt
      })),
      failedMessages: failedMessages.map(msg => ({
        id: msg.id,
        contactName: msg.contact?.name,
        contactPhone: msg.contact?.phone,
        errorMessage: msg.errorMessage,
        retryCount: msg.retryCount,
        processedAt: msg.processedAt
      })),
      nextMessage: nextMessage ? {
        id: nextMessage.id,
        contactName: nextMessage.contact?.name,
        contactPhone: nextMessage.contact?.phone,
        type: nextMessage.type,
        scheduledFor: nextMessage.scheduledFor,
        retryCount: nextMessage.retryCount
      } : null
    })
    
  } catch (error) {
    console.error('Error getting queue status:', error)
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
