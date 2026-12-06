import http from 'node:http';
import { env, envWarnings } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';
import { startScheduler } from './utils/scheduler.js';
import { expireStaleHolds } from './modules/bookings/expiry.service.js';
import { markNoShows } from './modules/bookings/booking.admin.js';
import { remindUnpaid } from './modules/payments/payments.sweep.js';
import { attachRealtime } from './modules/realtime/realtime.js';

let shuttingDown = false;

async function main() {
  envWarnings.forEach((w) => logger.warn(w));
  await connectDb(env.mongoUri);

  const server = http.createServer(createApp());
  // Slow or idle clients cannot hold connections open forever.
  server.requestTimeout = 30_000;
  server.headersTimeout = 20_000;
  const realtime = attachRealtime(server);
  server.listen(env.port, () => logger.info(`API listening on http://localhost:${env.port}`));
  const stopScheduler = startScheduler({ expireStaleHolds, markNoShows, remindUnpaid });

  // Graceful shutdown (EC-28): stop taking work, finish what is in flight, then exit.
  const shutdown = async (signal, code = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, shutting down`);
    stopScheduler();
    const forced = setTimeout(() => process.exit(code || 1), 10_000);
    forced.unref();
    try {
      await realtime.close();
      await new Promise((resolve) => server.close(resolve));
      await disconnectDb();
    } finally {
      process.exit(code);
    }
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // A bug must never fail silently (EC-27). A rejected promise nobody handled is
  // logged; an uncaught exception leaves the process in an unknown state, so it
  // exits cleanly and lets the process manager start a fresh one.
  process.on('unhandledRejection', (reason) => logger.error('Unhandled promise rejection', reason));
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', err);
    shutdown('uncaughtException', 1);
  });
}

main().catch((err) => {
  logger.error('Failed to start server', err);
  process.exit(1);
});
