# RingCentral SMS/MMS System - Monitor Report

## Verification Details
- **Date/Time:** 2025-12-03 05:02 UTC
- **Monitor Type:** Scheduled Hourly Check
- **Report ID:** monitor_report_2025-12-03_05-02

---

## System Status

### Worker Status: ✅ ONLINE
- **Process Name:** ringcentral-worker
- **Status:** online
- **PID:** 599
- **Uptime:** 13 seconds
- **Memory:** 124.9 MB
- **CPU:** 0%

### Supporting Processes
All supporting processes are running correctly:

| Process | Status | PID | Uptime | Memory |
|---------|--------|-----|--------|--------|
| ringcentral-worker | ✅ online | 599 | 13s | 124.9 MB |
| worker-monitor | ✅ online | 605 | 13s | 58.1 MB |
| system-supervisor | ✅ online | 612 | 13s | 57.9 MB |
| cron-recovery-server | ✅ online | 619 | 13s | 58.8 MB |

---

## Recovery Actions

### Recovery Executed: ✅ YES
**Reason:** Worker was not running when monitoring check started

**Recovery Steps Performed:**
1. ✅ Reinstalled project dependencies
2. ✅ Verified sharp library (image processing)
3. ✅ Regenerated Prisma Client
4. ✅ Stopped previous processes
5. ✅ Launched all PM2 processes
6. ✅ Started Guardian external monitor
7. ✅ Started Cron Recovery Server (port 3099)

**Recovery Result:** ✅ SUCCESS
- All processes successfully restarted
- System fully operational
- 24/7 monitoring active
- Auto-restart enabled

---

## Message Queue Statistics

### Database Query Results
- **Total Messages:** 6,953
- **Pending:** 0 messages
- **Completed:** 6,648 messages (95.6%)
- **Failed:** 131 messages (1.9%)
- **Remaining:** 174 messages (2.5%)

### Queue Health: ✅ HEALTHY
- No messages pending in queue
- High completion rate (95.6%)
- Low failure rate (1.9%)
- System processing normally

---

## System Health Summary

| Component | Status | Notes |
|-----------|--------|-------|
| PM2 Daemon | ✅ Running | All processes managed |
| Worker Process | ✅ Online | Processing messages |
| 24/7 Monitor | ✅ Active | Auto-restart enabled |
| Guardian | ✅ Active | External PM2 monitor |
| Cron Recovery | ✅ Active | Port 3099 listening |
| Message Queue | ✅ Healthy | 0 pending messages |
| Database | ✅ Connected | Query successful |

---

## Errors & Warnings

**No critical errors detected**

The system was offline at the start of this monitoring cycle but was successfully recovered through automated recovery procedures.

---

## Next Actions

- ✅ System is fully operational
- ✅ Monitoring will continue every hour
- ✅ Auto-recovery is enabled
- ✅ Guardian will restart PM2 if it crashes
- ✅ Cron-job.org endpoint available at port 3099

---

## Useful Commands

```bash
# View system status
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

**Report Generated:** 2025-12-03 05:02 UTC  
**Next Check:** 2025-12-03 06:02 UTC (estimated)
