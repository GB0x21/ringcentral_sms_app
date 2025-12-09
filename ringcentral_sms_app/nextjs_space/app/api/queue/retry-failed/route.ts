
import { NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"

const prisma = new PrismaClient()

export async function POST() {
  try {
    // Obtener todos los mensajes fallidos
    const failedMessages = await prisma.queuedMessage.findMany({
      where: {
        status: 'failed'
      }
    })
    
    // Resetearlos a pending con retryCount = 0
    const result = await prisma.queuedMessage.updateMany({
      where: {
        status: 'failed'
      },
      data: {
        status: 'pending',
        retryCount: 0,
        scheduledFor: new Date(),
        errorMessage: null
      }
    })
    
    console.log(`♻️ ${result.count} mensajes fallidos reintentándose`)
    
    return NextResponse.json({
      message: `${result.count} mensajes fallidos agregados nuevamente a la cola`,
      count: result.count
    })
    
  } catch (error) {
    console.error('Error retrying failed messages:', error)
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
