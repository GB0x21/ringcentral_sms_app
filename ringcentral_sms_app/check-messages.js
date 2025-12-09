require('dotenv').config();
const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');

async function checkMessages() {
  const prisma = new PrismaClient();
  
  try {
    const pending = await prisma.message.count({ where: { status: 'pending' } });
    const processing = await prisma.message.count({ where: { status: 'processing' } });
    const completed = await prisma.message.count({ where: { status: 'completed' } });
    const failed = await prisma.message.count({ where: { status: 'failed' } });
    
    console.log('Message counts:');
    console.log('- Pending:', pending);
    console.log('- Processing:', processing);
    console.log('- Completed:', completed);
    console.log('- Failed:', failed);
    console.log('- Total:', pending + processing + completed + failed);
    
    // Check recent completed messages
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentCompleted = await prisma.message.count({
      where: {
        status: 'completed',
        createdAt: { gte: yesterday }
      }
    });
    console.log('\nCompleted in last 24h (by createdAt):', recentCompleted);
    
    // Check by sentAt
    const recentCompletedBySentAt = await prisma.message.count({
      where: {
        status: 'completed',
        sentAt: { gte: yesterday }
      }
    });
    console.log('Completed in last 24h (by sentAt):', recentCompletedBySentAt);
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkMessages();
