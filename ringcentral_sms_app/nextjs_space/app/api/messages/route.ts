
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic";

const prisma = new PrismaClient()

export async function GET() {
  try {
    console.log('📥 Fetching messages from database...')
    
    const messages = await prisma.message.findMany({
      include: {
        contact: {
          select: {
            id: true,
            name: true,
            phone: true
          }
        }
      },
      orderBy: { sentAt: 'desc' },
      take: 200 // Aumentar límite para ver más mensajes
    })
    
    console.log(`✅ Found ${messages.length} messages`)
    
    return NextResponse.json({ 
      messages,
      success: true 
    })
  } catch (error: any) {
    console.error('❌ Error fetching messages:', error)
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    })
    
    return NextResponse.json(
      { 
        error: error.message || 'Error al obtener mensajes',
        success: false 
      },
      { status: 500 }
    )
  }
}
