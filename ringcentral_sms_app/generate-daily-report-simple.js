const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

async function generateDailyReport() {
  const today = new Date().toISOString().split('T')[0];
  const reportPath = path.join('/home/ubuntu/ringcentral_sms_app/monitor-reports', `daily-${today}.json`);
  
  // Load monitor state
  const stateFile = '/home/ubuntu/ringcentral_sms_app/monitor-state.json';
  let monitorState = {};
  if (fs.existsSync(stateFile)) {
    monitorState = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  }
  
  try {
    // Get database URL from .env
    const envContent = fs.readFileSync('/home/ubuntu/ringcentral_sms_app/.env', 'utf8');
    const dbUrlMatch = envContent.match(/DATABASE_URL=['"']([^'"']+)['"']/);
    const dbUrl = dbUrlMatch ? dbUrlMatch[1] : null;
    
    if (!dbUrl) {
      console.error('DATABASE_URL not found in .env');
      return;
    }
    
    // Query using psql
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    const completedLast24h = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='completed' AND \\"updatedAt\\" >= '${oneDayAgo}'"`
    ).toString().trim()) || 0;
    
    const failedLast24h = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='failed' AND \\"updatedAt\\" >= '${oneDayAgo}'"`
    ).toString().trim()) || 0;
    
    const pending = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='pending'"`
    ).toString().trim()) || 0;
    
    const processing = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='processing'"`
    ).toString().trim()) || 0;
    
    const totalCompleted = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='completed'"`
    ).toString().trim()) || 0;
    
    const totalFailed = parseInt(execSync(
      `psql "${dbUrl}" -t -c "SELECT COUNT(*) FROM \\"SmsMessage\\" WHERE status='failed'"`
    ).toString().trim()) || 0;
    
    // Calculate success rate
    const totalProcessed = completedLast24h + failedLast24h;
    const successRate = totalProcessed > 0 
      ? ((completedLast24h / totalProcessed) * 100).toFixed(1) 
      : '100.0';
    
    // Messages per hour
    const messagesPerHour = (completedLast24h / 24).toFixed(2);
    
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
    
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`✅ Daily report generated: ${reportPath}`);
    console.log(JSON.stringify(report, null, 2));
    
  } catch (error) {
    console.error('Error generating report:', error.message);
  }
}

generateDailyReport().catch(console.error);
