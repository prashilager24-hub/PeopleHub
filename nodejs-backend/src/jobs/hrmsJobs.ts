/**
 * HRMS jobs: welcome emails whose scheduled time has come (every 5 minutes), and accounts whose 60 days after an
 * exit are over are switched off (every night at 01:00 IST), and documents waiting for acknowledgement past their send-out
 * day are reminded every morning at 09:30 IST until acknowledged.
 */
import cron from 'node-cron';
import { logger } from '../config/logger';
import { sendDueWelcomes } from '../modules/hrms/onboarding.service';
import { closeExpiredAccess } from '../modules/hrms/exit.service';
import { remindAcks } from '../modules/hrms/documents.service';

let sending = false;

export function scheduleHrmsJobs(): void {
  cron.schedule('*/5 * * * *', () => {
    if (sending) return;
    sending = true;
    sendDueWelcomes()
      .then((n) => { if (n) logger.info({ sent: n }, 'Welcome emails sent'); })
      .catch((err) => logger.error({ err }, 'Welcome email job failed'))
      .finally(() => { sending = false; });
  }, { timezone: 'Asia/Kolkata' });
  cron.schedule('0 1 * * *', () => {
    closeExpiredAccess()
      .then((n) => { if (n) logger.info({ closed: n }, 'Accounts closed 60 days after exit'); })
      .catch((err) => logger.error({ err }, 'Exit access job failed'));
  }, { timezone: 'Asia/Kolkata' });
  cron.schedule('30 9 * * *', () => {
    remindAcks()
      .then((n) => { if (n) logger.info({ reminded: n }, 'Acknowledgement reminders sent'); })
      .catch((err) => logger.error({ err }, 'Acknowledgement reminder job failed'));
  }, { timezone: 'Asia/Kolkata' });
  logger.info('HRMS jobs scheduled (welcome emails every 5 min, exit access at 01:00 IST, acknowledgement reminders at 09:30 IST)');
}
