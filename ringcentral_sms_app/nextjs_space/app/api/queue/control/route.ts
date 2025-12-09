
import { NextRequest, NextResponse } from 'next/server'
import { getRingCentralService } from '@/lib/ringcentral'

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    const { action } = await request.json()
    const ringCentralService = getRingCentralService()
    
    switch (action) {
      case 'pause':
        ringCentralService.pauseQueue()
        return NextResponse.json({ 
          message: 'Worker pausado',
          status: 'paused'
        })
        
      case 'resume':
        ringCentralService.resumeQueue()
        return NextResponse.json({ 
          message: 'Worker reanudado',
          status: 'running'
        })
        
      case 'stop':
        ringCentralService.stopWorker()
        return NextResponse.json({ 
          message: 'Worker detenido',
          status: 'stopped'
        })
        
      case 'start':
        ringCentralService.startWorker()
        return NextResponse.json({ 
          message: 'Worker iniciado',
          status: 'running'
        })
        
      case 'restart':
        // Detener y reiniciar completamente
        ringCentralService.stopWorker()
        await new Promise(resolve => setTimeout(resolve, 1000))
        ringCentralService.startWorker()
        return NextResponse.json({ 
          message: 'Worker reiniciado exitosamente',
          status: 'running'
        })
        
      case 'clear':
        const clearedCount = await ringCentralService.clearQueue()
        return NextResponse.json({ 
          message: `${clearedCount} mensajes eliminados de la cola`,
          clearedCount
        })
        
      default:
        return NextResponse.json(
          { message: 'Acción no válida' },
          { status: 400 }
        )
    }
    
  } catch (error) {
    console.error('Error controlling queue:', error)
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
