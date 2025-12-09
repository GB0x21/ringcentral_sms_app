
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// GET /api/campaigns - Obtener todas las campañas
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');

    const where: any = {};
    if (status) {
      where.status = status;
    }

    const campaigns = await prisma.campaign.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            queuedMessages: true,
            messages: true,
          }
        }
      }
    });

    return NextResponse.json({ campaigns });
  } catch (error: any) {
    console.error('Error fetching campaigns:', error);
    return NextResponse.json(
      { error: 'Error al obtener campañas', details: error.message },
      { status: 500 }
    );
  }
}

// POST /api/campaigns - Crear una nueva campaña
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      name,
      description,
      content,
      imageUrl,
      type,
      contactIds,
      groupIds,
      scheduledFor
    } = body;

    if (!name || !content) {
      return NextResponse.json(
        { error: 'Nombre y contenido son requeridos' },
        { status: 400 }
      );
    }

    // Obtener los contactos según los IDs o grupos proporcionados
    let contacts = [];
    
    if (contactIds && contactIds.length > 0) {
      contacts = await prisma.contact.findMany({
        where: { id: { in: contactIds } }
      });
    } else if (groupIds && groupIds.length > 0) {
      contacts = await prisma.contact.findMany({
        where: { groupId: { in: groupIds } }
      });
    } else {
      // Si no se especifican contactIds ni groupIds, obtener todos los contactos
      contacts = await prisma.contact.findMany();
    }

    if (contacts.length === 0) {
      return NextResponse.json(
        { error: 'No se encontraron contactos' },
        { status: 400 }
      );
    }

    // Crear la campaña
    const campaign = await prisma.campaign.create({
      data: {
        name,
        description,
        content,
        imageUrl,
        type: imageUrl ? 'mms' : type || 'sms',
        totalMessages: contacts.length,
        status: scheduledFor ? 'scheduled' : 'draft',
        scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      }
    });

    // ============ OPTIMIZACIÓN PARA 100K+ MENSAJES ============
    // Crear todos los mensajes en la cola usando inserción por lotes optimizada
    const batchSize = 500; // Óptimo para balance memoria/rendimiento
    const totalBatches = Math.ceil(contacts.length / batchSize);
    
    console.log(`📦 Creando campaña "${name}" con ${contacts.length.toLocaleString()} mensajes...`);
    console.log(`   📊 Estrategia: ${totalBatches} lotes de ${batchSize} mensajes`);
    console.log(`   💾 Tiempo estimado: ~${Math.ceil(totalBatches / 6)} segundos`);
    
    let totalInserted = 0;
    const startTime = Date.now();
    
    for (let i = 0; i < contacts.length; i += batchSize) {
      const batch = contacts.slice(i, i + batchSize);
      const currentBatch = Math.floor(i / batchSize) + 1;
      
      const queuedMessages = batch.map((contact, batchIndex) => ({
        contactId: contact.id,
        campaignId: campaign.id,
        campaignSequence: i + batchIndex + 1,
        content,
        imageUrl,
        type: imageUrl ? 'mms' : 'sms',
        status: 'pending',
        priority: 0,
        scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
      }));

      const result = await prisma.queuedMessage.createMany({
        data: queuedMessages,
        skipDuplicates: true
      });
      
      totalInserted += result.count;
      const progress = ((currentBatch / totalBatches) * 100).toFixed(1);
      console.log(`   ✅ Lote ${currentBatch}/${totalBatches} (${progress}%) - ${result.count} mensajes insertados`);
      
      // Liberar memoria agresivamente entre lotes
      if (global.gc) {
        global.gc();
      }
      
      // Pequeña pausa cada 10 lotes para no sobrecargar la BD
      if (currentBatch % 10 === 0 && i + batchSize < contacts.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    
    const elapsedTime = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`✅ Campaña creada exitosamente: ${totalInserted.toLocaleString()} mensajes en ${elapsedTime}s`);
    console.log(`   📈 Velocidad: ${Math.floor(totalInserted / parseFloat(elapsedTime))} mensajes/segundo`);

    return NextResponse.json({
      success: true,
      campaign: {
        ...campaign,
        messagesCreated: contacts.length
      }
    });
  } catch (error: any) {
    console.error('Error creating campaign:', error);
    return NextResponse.json(
      { error: 'Error al crear campaña', details: error.message },
      { status: 500 }
    );
  }
}
