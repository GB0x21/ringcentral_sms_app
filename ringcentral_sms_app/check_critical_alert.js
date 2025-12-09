const fs = require('fs');
const path = require('path');

const STATE_FILE = '/home/ubuntu/ringcentral_sms_app/monitor-state.json';

async function checkCriticalAlert() {
  try {
    const stateData = fs.readFileSync(STATE_FILE, 'utf8');
    const state = JSON.parse(stateData);
    
    console.log(`Consecutive failures: ${state.consecutiveFailures}`);
    console.log(`Max allowed: 3`);
    
    if (state.consecutiveFailures >= 3) {
      console.log('⚠️ CRITICAL ALERT CONDITION MET - 3 consecutive failures detected');
      
      // Load database connection
      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();
      
      try {
        // Log critical alert to database
        await prisma.operation_log.create({
          data: {
            operation: 'critical_alert',
            category: 'system_monitor',
            level: 'error',
            message: `Sistema falló 3 veces consecutivas. Total checks: ${state.totalChecks}, Total reinicios: ${state.totalRestarts}`,
            metadata: {
              consecutiveFailures: state.consecutiveFailures,
              totalChecks: state.totalChecks,
              totalRestarts: state.totalRestarts,
              lastRestartTime: state.lastRestartTime,
              lastHealthyTime: state.lastHealthyTime
            }
          }
        });
        
        console.log('✅ Critical alert logged to database');
      } finally {
        await prisma.$disconnect();
      }
    } else {
      console.log('✅ No critical alert needed - system is recovering normally');
    }
  } catch (error) {
    console.error('Error checking critical alert:', error);
    process.exit(1);
  }
}

checkCriticalAlert();
