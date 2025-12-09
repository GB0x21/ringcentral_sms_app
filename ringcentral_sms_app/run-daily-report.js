require('dotenv').config({ path: '/home/ubuntu/ringcentral_sms_app/nextjs_space/.env' });

const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');
const fs = require('fs');
const path = require('path');

const CONFIG = {
  REPORTS_DIR: '/home/ubuntu/ringcentral_sms_app/monitor-reports'
};

async function generateDailyReport(prisma) {
  const today = new Date().toISOString().split('T')[0];
  const reportFile = path.join(CONFIG.REPORTS_DIR, `daily-${today}.json`);
  
  try {
    // Get 24 hours ago
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    // Query messages from last 24 hours using groupBy
    const messagesLast24h = await prisma.queuedMessage.groupBy({
      by: ['status'],
      where: {
        processedAt: { gte: oneDayAgo }
      },
      _count: true
    });
    
    // Get current queue status
    const currentStatus = await prisma.queuedMessage.groupBy({
      by: ['status'],
      _count: true
    });
    
    // Parse results
    const completedLast24h = messagesLast24h.find(m => m.status === 'completed')?._count || 0;
    const failedLast24h = messagesLast24h.find(m => m.status === 'failed')?._count || 0;
    
    const pending = currentStatus.find(m => m.status === 'pending')?._count || 0;
    const processing = currentStatus.find(m => m.status === 'processing')?._count || 0;
    const totalCompleted = currentStatus.find(m => m.status === 'completed')?._count || 0;
    const totalFailed = currentStatus.find(m => m.status === 'failed')?._count || 0;
    
    // Calculate success rate
    const totalProcessed = completedLast24h + failedLast24h;
    const successRate = totalProcessed > 0 
      ? ((completedLast24h / totalProcessed) * 100).toFixed(1) 
      : '100.0';
    
    // Messages per hour
    const messagesPerHour = (completedLast24h / 24).toFixed(2);
    
    // Load monitor state
    const stateFile = '/home/ubuntu/ringcentral_sms_app/monitor-state.json';
    let monitorState = {};
    if (fs.existsSync(stateFile)) {
      monitorState = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    }
    
    const report = {
      date: today,
      generatedAt: new Date().toISOString(),
      period: '24 hours',
      statistics: {
        messagesCompleted: completedLast24h,
        messagesFailed: failedLast24h,
        messagesPending: pending,
        messagesProcessing: processing,
        totalCompleted,
        totalFailed,
        successRate: `${successRate}%`,
        messagesPerHour
      },
      monitoring: {
        totalChecks: monitorState.totalChecks || 0,
        totalRestarts: monitorState.totalRestarts || 0,
        consecutiveFailures: monitorState.consecutiveFailures || 0,
        lastSuccessfulCheck: monitorState.lastHealthyTime || null,
        lastRestartTime: monitorState.lastRestartTime ? new Date(monitorState.lastRestartTime).toISOString() : null
      }
    };
    
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    console.log(`✅ Daily report generated: ${reportFile}`);
    console.log(JSON.stringify(report, null, 2));
    
  } catch (error) {
    console.error('❌ Error generating daily report:', error.message);
    throw error;
  }
}

async function main() {
  const prisma = new PrismaClient();
  
  try {
    await generateDailyReport(prisma);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
