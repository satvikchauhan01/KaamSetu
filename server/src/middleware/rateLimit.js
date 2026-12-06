import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

// Rate limits for auth, OTP and booking endpoints (R6.6). Turned off only through
// RATE_LIMIT_ENABLED=false, which the test environment and local load tests use.
function limiter(windowMinutes, limit, { skip } = {}) {
  if (!env.rateLimitEnabled) return (req, res, next) => next();
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(skip && { skip }),
    handler: (req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' } });
    },
  });
}

// A loose cap on every API call from one address, so a script cannot flood the
// server; the tighter limits below still apply. Payment webhooks come from the
// gateway, not from users, and are left out.
export const apiLimiter = limiter(1, 600, { skip: (req) => req.originalUrl.startsWith('/api/v1/payments/webhook/') });
export const searchLimiter = limiter(1, 60); // public, and the most expensive query
export const uploadLimiter = limiter(15, 10); // checked before the file is read
export const authLimiter = limiter(15, 20);
export const otpLimiter = limiter(10, 15);
export const bookingLimiter = limiter(10, 30);
export const chatLimiter = limiter(1, 30);
export const paymentLimiter = limiter(10, 30);
export const classifyLimiter = limiter(1, 30);
