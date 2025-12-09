# RingCentral SMS/MMS System - Monitor Report

## Verification Details
- **Date/Time:** 2025-12-03 06:02 UTC
- **Monitor Type:** Scheduled Hourly Check
- **Report ID:** monitor_report_2025-12-03_06-02

---

## System Status

### Worker Status: ✅ ONLINE
- **Process Name:** ringcentral-worker
- **Status:** online
- **PID:** 599
- **Uptime:** 13 seconds
- **Memory:** 122.7 MB
- **CPU:** 0%

### Recovery Action: ✅ EXECUTED
**Reason:** Worker was not running (PM2 showed no active processes)

**Recovery Steps Performed:**
1. ✅ Reinstalled project dependencies
2. ✅ Verified sharp library (image processing)
3. ✅ Regenerated Prisma Client
4. ✅ Stopped previous processes
5. ✅ Launched all system processes via PM2
6. ✅ Started Guardian external monitor
7. ✅ Started Cron Recovery Server (port 3099)

**Recovery Result:** SUCCESS - All systems operational

---

## Active Processes

| ID | Process Name | Status | PID | Uptime | Memory | CPU |
|----|--------------|--------|-----|--------|--------|-----|
| 0 | ringcentral-worker | online | 599 | 13s | 122.7mb | 0% |
| 1 | worker-monitor | online | 605 | 13s | 57.2mb | 0% |
| 2 | system-supervisor | online | 612 | 13s | 56.9mb | 0% |
| 3 | cron-recovery-server | online | 619 | 13s | 58.3mb | 0% |

---

## Message Queue Statistics

### Current Queue Status
- **Pending Messages:** 0
- **Completed Messages:** 6,648
- **Failed Messages:** 131
- **Total Messages:** 6,953

### Queue Health
- ✅ No messages pending (queue is clear)
- ✅ High completion rate: 95.6% (6,648/6,953)
- ⚠️ Failed messages: 1.9% (131/6,953)

---

## System Health Summary

### Overall Status: ✅ HEALTHY
- ✅ Worker process running normally
- ✅ All monitoring processes active
- ✅ Message queue operational
- ✅ Auto-recovery system enabled
- ✅ External monitoring active (Guardian + Cron Recovery)

### Automatic Recovery Features Active
- **PM2 Auto-restart:** Enabled
- **Worker Monitor (24/7):** Online - Auto-restarts worker if stopped
- **System Supervisor:** Online - Monitors overall system health
- **Guardian:** Online (PID: 721) - External PM2 monitor
- **Cron Recovery Server:** Online (Port 3099) - Remote health checks

---

## Errors/Warnings

### No Critical Errors Detected

**Minor Notes:**
- System was down at check time, but automatic recovery was successful
- 131 failed messages in queue (1.9% failure rate is within acceptable range)

---

## Next Actions

### Automatic
- Continue hourly monitoring
- Auto-recovery will trigger if worker stops
- Guardian will restart PM2 if it crashes

### Manual (if needed)
- Review failed messages if failure rate increases above 5%
- Check logs if worker restarts frequently: `pm2 logs ringcentral-worker`

---

## Useful Commands

```bash
# View current status
/home/ubuntu/.npm-global/bin/pm2 status

# View worker logs
/home/ubuntu/.npm-global/bin/pm2 logs ringcentral-worker

# View monitor logs
/home/ubuntu/.npm-global/bin/pm2 logs worker-monitor

# View guardian logs
tail -f /home/ubuntu/ringcentral_sms_app/guardian.log

# Restart all processes
/home/ubuntu/.npm-global/bin/pm2 restart all

# Manual recovery
cd /home/ubuntu/ringcentral_sms_app && bash post-checkpoint.sh
```

---

**Report Generated:** 2025-12-03 06:02 UTC  
**Next Check:** 2025-12-03 07:02 UTC (in 1 hour)
