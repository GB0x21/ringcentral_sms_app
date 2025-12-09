import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { cleanOldLogs } from '@/lib/operation-logger';

export const dynamic = 'force-dynamic';

/**
 * GET /api/logs
 * Obtiene logs de operaciones con filtros y paginación
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    // Parámetros de filtrado
    const level = searchParams.get('level'); // 'info', 'warn', 'error', 'success'
    const category = searchParams.get('category'); // 'auth', 'worker', 'message', etc.
    const operation = searchParams.get('operation');
    const search = searchParams.get('search'); // Búsqueda en mensaje
    const contactId = searchParams.get('contactId');
    const campaignId = searchParams.get('campaignId');
    
    // Parámetros de paginación
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const skip = (page - 1) * limit;
    
    // Construir filtros
    const where: any = {};
    
    if (level) where.level = level;
    if (category) where.category = category;
    if (operation) where.operation = operation;
    if (contactId) where.contactId = contactId;
    if (campaignId) where.campaignId = campaignId;
    
    if (search) {
      where.OR = [
        { message: { contains: search, mode: 'insensitive' } },
        { operation: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    // Obtener logs y total
    const [logs, total] = await Promise.all([
      prisma.operationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip,
      }),
      prisma.operationLog.count({ where }),
    ]);
    
    // Calcular estadísticas
    const stats = await prisma.operationLog.groupBy({
      by: ['level'],
      _count: true,
      where: {
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Últimas 24 horas
        },
      },
    });
    
    const statsMap: Record<string, number> = {};
    stats.forEach(stat => {
      statsMap[stat.level] = stat._count;
    });
    
    return NextResponse.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        last24h: statsMap,
        total,
      },
    });
  } catch (error: any) {
    console.error('[API] Error obteniendo logs:', error);
    return NextResponse.json(
      { error: 'Error al obtener logs', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/logs
 * Limpia logs antiguos
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const daysToKeep = parseInt(searchParams.get('daysToKeep') || '30');
    
    const deletedCount = await cleanOldLogs(daysToKeep);
    
    return NextResponse.json({
      success: true,
      deletedCount,
      message: `Se eliminaron ${deletedCount} logs antiguos`,
    });
  } catch (error: any) {
    console.error('[API] Error limpiando logs:', error);
    return NextResponse.json(
      { error: 'Error al limpiar logs', details: error.message },
      { status: 500 }
    );
  }
}
