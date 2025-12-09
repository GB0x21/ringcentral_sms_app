const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL
    }
  }
});

async function checkLogs() {
  try {
    const logs = await prisma.operationLog.findMany({
      where: {
        createdAt: {
          gte: new Date('2025-12-03T15:00:00Z')
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    
    console.log(`\nFound ${logs.length} operation logs since 15:00 UTC:\n`);
    logs.forEach(log => {
      console.log(`[${log.createdAt.toISOString()}] ${log.level.toUpperCase()} - ${log.category}: ${log.operation}`);
      console.log(`  Message: ${log.message}`);
      if (log.details) {
        console.log(`  Details: ${log.details.substring(0, 100)}...`);
      }
      console.log('');
    });
  } catch (error) {
    console.error('Error checking logs:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkLogs();
