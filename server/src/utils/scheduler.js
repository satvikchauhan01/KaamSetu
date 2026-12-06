import { MAINTENANCE_SWEEP_SECONDS } from '../config/constants.js';
import { logger } from './logger.js';

// Runs background sweeps (expired holds, no-shows, payment reminders) every
// minute. A sweep that is still running is not started again, and one sweep
// failing never stops the others. Returns a stop function for graceful shutdown.
export function startScheduler(jobs, seconds = MAINTENANCE_SWEEP_SECONDS) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    for (const [name, job] of Object.entries(jobs)) {
      try {
        const n = await job(new Date());
        if (n) logger.info(`${name}: ${n} record(s) updated`);
      } catch (err) {
        logger.error(`Background job ${name} failed`, err);
      }
    }
    running = false;
  };
  const timer = setInterval(tick, seconds * 1000);
  timer.unref();
  return () => clearInterval(timer);
}
