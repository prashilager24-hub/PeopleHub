import { env } from './config/env';
import { logger } from './config/logger';
import { testConnection } from './config/db';
import app from './app';
import { scheduleDailyAudit } from './jobs/dailyTaskAudit';
import { scheduleAppraisalJob } from './jobs/appraisalCycle';
import { scheduleEfficiencyCalculation } from './jobs/efficiencyCalculation';
import { scheduleNotifications } from './jobs/notificationScheduler';
import { scheduleHrmsJobs } from './jobs/hrmsJobs';

const server = app.listen(env.PORT, async () => {
  try {
    await testConnection();
    logger.info({ port: env.PORT }, '✅  Database connection OK');
    logger.info({ port: env.PORT }, `🚀  Taskly API listening on port ${env.PORT}`);

    // ── Scheduled jobs ───────────────────────────────────────────────────────
    scheduleDailyAudit();   // Daily task entry audit at 10:00 AM IST
    scheduleAppraisalJob(); // Appraisal cycles at 00:30 AM IST (APPRAISAL_JOB_ENABLED=false switches it off)
    scheduleEfficiencyCalculation();   // Daily efficiency and utilization summary at 6:00 AM IST
    scheduleNotifications();   // Scheduled and weekly notifications, every minute
    scheduleHrmsJobs();        // HRMS: welcome emails (every 5 min), exit access ends (01:00 IST)
  } catch (err) {
    logger.fatal({ err }, '❌  Database connection failed — shutting down');
    process.exit(1);
  }
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
function shutdown(signal: string) {
  logger.info({ signal }, 'Received shutdown signal');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });

  // Force exit after 10 s if connections linger
  setTimeout(() => {
    logger.error('Forcing exit after 10 s timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception — shutting down');
  process.exit(1);
});
