
/**
 * Script de verificación rápida del estado de la cola
 * Útil para debugging y monitoreo manual
 */

// Cargar variables de entorno desde nextjs_space/.env
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'nextjs_space', '.env') });

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkQueue() {
  try {
    const stats = {
      pending: await prisma.queuedMessage.count({ where: { status: 'pending' } }),
      processing: await prisma.queuedMessage.count({ where: { status: 'processing' } }),
      completed: await prisma.queuedMessage.count({ where: { status: 'completed' } }),
      failed: await prisma.queuedMessage.count({ where: { status: 'failed' } })
    };
    
    const total = stats.pending + stats.processing + stats.completed + stats.failed;
    const estimatedMinutes = Math.ceil(stats.pending / 10); // 10 mensajes/minuto
    
    console.log('\n📊 Estado de la Cola de Mensajes\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📤 Pendientes:   ${stats.pending.toLocaleString()}`);
    console.log(`⚙️  Procesando:   ${stats.processing}`);
    console.log(`✅ Completados:  ${stats.completed.toLocaleString()}`);
    console.log(`❌ Fallidos:     ${stats.failed}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📊 Total:        ${total.toLocaleString()}`);
    console.log(`⏱️  Tiempo est.:  ~${estimatedMinutes} minutos (${(estimatedMinutes / 60).toFixed(1)} horas)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    // Verificar mensajes atascados
    const twoMinutesAgo = new Date(Date.now() - 120000);
    const stuckMessages = await prisma.queuedMessage.findMany({
      where: {
        status: 'processing',
        lastAttempt: { lt: twoMinutesAgo }
      },
      take: 5
    });
    
    if (stuckMessages.length > 0) {
      console.log('⚠️  Mensajes Atascados Detectados:');
      for (const msg of stuckMessages) {
        const minutesStuck = msg.lastAttempt 
          ? Math.floor((Date.now() - msg.lastAttempt.getTime()) / 60000)
          : 'N/A';
        console.log(`   - ID: ${msg.id} (atascado ${minutesStuck} minutos)`);
      }
      console.log('');
    }
    
    // Mostrar próximos mensajes a enviar
    const nextMessages = await prisma.queuedMessage.findMany({
      where: { status: 'pending' },
      orderBy: { scheduledFor: 'asc' },
      take: 3,
      include: { contact: true }
    });
    
    if (nextMessages.length > 0) {
      console.log('📋 Próximos 3 mensajes:');
      for (const msg of nextMessages) {
        console.log(`   - ${msg.contact?.phone || 'N/A'} (${msg.type}) - Programado: ${msg.scheduledFor.toLocaleString()}`);
      }
      console.log('');
    }
    
    // Mostrar errores recientes si hay
    if (stats.failed > 0) {
      const failedMessages = await prisma.queuedMessage.findMany({
        where: { status: 'failed' },
        orderBy: { processedAt: 'desc' },
        take: 3,
        include: { contact: true }
      });
      
      console.log('❌ Últimos mensajes fallidos:');
      for (const msg of failedMessages) {
        console.log(`   - ${msg.contact?.phone || 'N/A'}: ${msg.errorMessage || 'Sin error especificado'}`);
      }
      console.log('');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkQueue();
