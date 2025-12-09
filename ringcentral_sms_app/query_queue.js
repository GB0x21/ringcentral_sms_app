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
    const pending = await prisma.message.count({
      where: { status: 'pending' }
    });
    
    const completed = await prisma.message.count({
      where: { status: 'sent' }
    });
    
    const failed = await prisma.message.count({
      where: { status: 'failed' }
    });
    
    const total = await prisma.message.count();
    
    console.log(JSON.stringify({
      pending,
      completed,
      failed,
      total
    }));
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

getQueueStats();
