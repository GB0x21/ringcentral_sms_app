import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const prisma = new PrismaClient();

export const dynamic = 'force-dynamic';

/**
 * 📊 GET /api/system/stats
 * 
 * Obtiene estadísticas avanzadas del sistema para el dashboard de monitoreo.
 * Incluye información sobre:
 * - Mensajes en cola (pending, processing, completed, failed)
 * - Performance del worker (throughput, uptime, memoria)
 * - Campañas activas
 * - Logs recientes
 * - Estado del sistema (PM2, bases de datos)
 */
export async function GET() {
  try {
    // 1. Obtener conteos de mensajes por estado
    const [pendingCount, processingCount, completedCount, failedCount] = await Promise.all([
      prisma.queuedMessage.count({ where: { status: 'pending' } }),
      prisma.queuedMessage.count({ where: { status: 'processing' } }),
      prisma.queuedMessage.count({ where: { status: 'completed' } }),
      prisma.queuedMessage.count({ where: { status: 'failed' } })
    ]);
    
    // 2. Obtener campañas activas
    const activeCampaigns = await prisma.campaign.count({
      where: {
        status: {
          in: ['scheduled', 'sending']
        }
      }
    });
    
    // 3. Obtener mensajes procesados en las últimas 24 horas
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentCompleted = await prisma.queuedMessage.count({
      where: {
        status: 'completed',
        processedAt: {
          gte: last24h
        }
      }
    });
    
    // 4. Calcular throughput (mensajes por hora)
    const hoursSince = (Date.now() - last24h.getTime()) / (1000 * 60 * 60);
    const messagesPerHour = Math.round(recentCompleted / hoursSince);
    
    // 5. Estimar tiempo restante
    const remainingTime = pendingCount > 0 && messagesPerHour > 0
      ? Math.round(pendingCount / messagesPerHour)
      : 0;
    
    // 6. Success rate de las últimas 24h
    const recentTotal = recentCompleted + await prisma.queuedMessage.count({
      where: {
        status: 'failed',
        processedAt: {
          gte: last24h
        }
      }
    });
    const successRate = recentTotal > 0 ? (recentCompleted / recentTotal) * 100 : 100;
    
    // 7. Obtener estado del PM2 worker
    let workerStatus = 'unknown';
    let workerUptime = 0;
    let workerMemoryMB = 0;
    let workerCpu = 0;
    
    try {
      const { stdout } = await execAsync('timeout 5s pm2 jlist', {
        cwd: '/home/ubuntu/ringcentral_sms_app'
      });
      
      const processes = JSON.parse(stdout);
      const worker = processes.find((p: any) => p.name === 'ringcentral-worker');
      
      if (worker) {
        workerStatus = worker.pm2_env.status;
        workerUptime = Math.round((Date.now() - worker.pm2_env.pm_uptime) / 1000);
        workerMemoryMB = Math.round(worker.monit.memory / (1024 * 1024));
        workerCpu = worker.monit.cpu;
      }
    } catch (error) {
      console.error('Error obteniendo estado PM2:', error);
    }
    
    // 8. Obtener logs de errores recientes (solo los últimos 10)
    const recentErrors = await prisma.operationLog.findMany({
      where: {
        level: 'error',
        createdAt: {
          gte: last24h
        }
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: 10,
      select: {
        id: true,
        category: true,
        operation: true,
        message: true,
        createdAt: true
      }
    });
    
    // 9. Obtener contadores de contactos y grupos
    const [contactsCount, groupsCount] = await Promise.all([
      prisma.contact.count(),
      prisma.group.count()
    ]);
    
    return NextResponse.json({
      queue: {
        pending: pendingCount,
        processing: processingCount,
        completed: completedCount,
        failed: failedCount,
        total: pendingCount + processingCount + completedCount + failedCount
      },
      performance: {
        messagesPerHour,
        successRate: Math.round(successRate * 10) / 10,
        recentCompleted,
        remainingTimeHours: remainingTime
      },
      worker: {
        status: workerStatus,
        uptimeSeconds: workerUptime,
        uptimeHours: Math.round(workerUptime / 3600 * 10) / 10,
        memoryMB: workerMemoryMB,
        cpuPercent: workerCpu
      },
      campaigns: {
        active: activeCampaigns
      },
      database: {
        contacts: contactsCount,
        groups: groupsCount
      },
      errors: recentErrors,
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Error obteniendo estadísticas del sistema:', error);
    return NextResponse.json(
      { 
        error: 'Error obteniendo estadísticas',
        message: error.message 
      },
      { status: 500 }
    );
  } finally {
    await prisma.$disconnect();
  }
}
