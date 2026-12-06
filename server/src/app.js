import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { requestId } from './middleware/requestId.js';
import { checkOrigin } from './middleware/origin.js';
import { apiLimiter } from './middleware/rateLimit.js';
import metaRoutes from './modules/meta/meta.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import providerRoutes from './modules/providers/providers.routes.js';
import availabilityRoutes from './modules/availability/availability.routes.js';
import documentRoutes from './modules/documents/documents.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import bookingRoutes from './modules/bookings/bookings.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
import notificationRoutes from './modules/notifications/notifications.routes.js';
import { registerNotificationHandlers } from './modules/notifications/notifications.handlers.js';
import paymentRoutes from './modules/payments/payments.routes.js';
import reviewRoutes from './modules/reviews/reviews.routes.js';
import issueRoutes from './modules/issues/issues.routes.js';
import classifierRoutes from './modules/classifier/classifier.routes.js';
import { registerPaymentHandlers } from './modules/payments/payments.handlers.js';
import { registerIssueHandlers } from './modules/issues/issues.handlers.js';

// Builds the Express app without listening, so tests can use it directly.
// `now` is the clock used by time-based rules (booking lead time, OTP locks,
// "only on the booking date"); tests pass a fake clock.
export function createApp({ now = () => new Date() } = {}) {
  registerNotificationHandlers();
  registerPaymentHandlers();
  registerIssueHandlers();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.clientOrigins, credentials: true }));
  app.use(checkOrigin);
  app.use('/api/v1', apiLimiter);
  // Payment webhooks are signed over the exact bytes received (R6.9), so keep them.
  app.use(express.json({
    limit: '100kb',
    verify: (req, res, buf) => {
      if (req.originalUrl.startsWith('/api/v1/payments/webhook/')) req.rawBody = buf;
    },
  }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    req.now = now();
    next();
  });

  app.use('/api/v1', metaRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/providers', providerRoutes);
  app.use('/api/v1/availability', availabilityRoutes);
  app.use('/api/v1/documents', documentRoutes);
  app.use('/api/v1/admin', adminRoutes);
  // Chat first: its /:bookingId/messages paths share the /bookings prefix.
  app.use('/api/v1/bookings', chatRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/reviews', reviewRoutes);
  app.use('/api/v1/issues', issueRoutes);
  app.use('/api/v1/classify', classifierRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
