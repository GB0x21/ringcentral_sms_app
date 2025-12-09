const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://role_1685c7785c:KmpeJ2byAjmuI5t8xtEBalulVYmcLnKK@db-1685c7785c.db002.hosteddb.reai.io:5432/1685c7785c'
    }
  }
});

async function getQueueStats() {
  try {
    const pending = await prisma.queuedMessage.count({
      where: { status: 'pending' }
    });
    
    const processing = await prisma.queuedMessage.count({
      where: { status: 'processing' }
    });
    
    const completed = await prisma.queuedMessage.count({
      where: { status: 'completed' }
    });
    
    const failed = await prisma.queuedMessage.count({
      where: { status: 'failed' }
    });
    
    const total = await prisma.queuedMessage.count();
    
    console.log(JSON.stringify({
      pending,
      processing,
      completed,
      failed,
      total
    }));
    
  } catch (error) {
    console.error('Error querying database:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

getQueueStats();
