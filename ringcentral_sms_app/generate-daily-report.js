#!/usr/bin/env node

require('dotenv').config({ path: '/home/ubuntu/ringcentral_sms_app/nextjs_space/.env' });

const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');
const fs = require('fs');
const path = require('path');

async function generateDailyReport() {
  const prisma = new PrismaClient();
  
  try {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    
    // Get messages from last 24 hours
    const completedLast24h = await prisma.queuedMessage.count({
      where: {
        status: 'completed',
        processedAt: { gte: yesterday }
      }
    });
    
    const failedLast24h = await prisma.queuedMessage.count({
      where: {
        status: 'failed',
        processedAt: { gte: yesterday }
      }
    });
    
    // Get current queue status
    const pending = await prisma.queuedMessage.count({ where: { status: 'pending' } });
    const processing = await prisma.queuedMessage.count({ where: { status: 'processing' } });
    const totalCompleted = await prisma.queuedMessage.count({ where: { status: 'completed' } });
    const totalFailed = await prisma.queuedMessage.count({ where: { status: 'failed' } });
    
    // Calculate success rate
    const total24h = completedLast24h + failedLast24h;
    const successRate = total24h > 0 ? ((completedLast24h / total24h) * 100).toFixed(1) : '100.0';
    const messagesPerHour = (completedLast24h / 24).toFixed(2);
    
    // Read monitor state
    const stateFile = '/home/ubuntu/ringcentral_sms_app/monitor-state.json';
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    
    const report = {
      date: now.toISOString().split('T')[0],
      generatedAt: now.toISOString(),
      period: '24 hours',
      statistics: {
        messagesCompleted: completedLast24h,
        messagesFailed: failedLast24h,
        messagesPending: pending,
        messagesProcessing: processing,
        totalCompleted,
        totalFailed,
        successRate: successRate + '%',
        messagesPerHour
      },
      monitoring: {
        totalChecks: state.totalChecks,
        totalRestarts: state.totalRestarts,
        consecutiveFailures: state.consecutiveFailures,
        lastSuccessfulCheck: new Date(state.lastSuccessfulCheck).toISOString(),
        lastRestartTime: new Date(state.lastRestartTime).toISOString()
      }
    };
    
    const reportPath = path.join('/home/ubuntu/ringcentral_sms_app/monitor-reports', `daily-${report.date}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    
    console.log(JSON.stringify(report, null, 2));
    
  } finally {
    await prisma.$disconnect();
  }
}

generateDailyReport().catch(console.error);
