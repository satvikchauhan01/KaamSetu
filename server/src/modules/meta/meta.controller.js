import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import {
  BOOKING_HOLD_MINUTES, CATEGORIES, CHAT_DAYS_AFTER_COMPLETION, LATE_CANCEL_MINUTES, MAX_BOOKING_DAYS_AHEAD,
  MAX_RESCHEDULES, MIN_BOOKING_LEAD_MINUTES, REVIEW_WINDOW_DAYS, SLOT_MINUTES,
} from '../../config/constants.js';

const startedAt = Date.now();

// Readiness: 503 while the database is not connected, so a load balancer stops
// sending traffic to this instance until it recovers (EC-32).
export function health(req, res) {
  const db = mongoose.connection.readyState === 1;
  res.status(db ? 200 : 503).json({ ok: db, db, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) });
}

// Facts the client needs from the server instead of hard-coding them, including
// the server's clock: a phone with a wrong date must not show the wrong "today" (EC-29).
export function meta(req, res) {
  res.json({
    serverTime: req.now.toISOString(),
    timeZone: 'Asia/Kolkata',
    categories: CATEGORIES,
    paymentProvider: env.paymentProvider,
    limits: {
      slotMinutes: SLOT_MINUTES,
      holdMinutes: BOOKING_HOLD_MINUTES,
      minLeadMinutes: MIN_BOOKING_LEAD_MINUTES,
      maxDaysAhead: MAX_BOOKING_DAYS_AHEAD,
      lateCancelMinutes: LATE_CANCEL_MINUTES,
      maxReschedules: MAX_RESCHEDULES,
      chatDaysAfterCompletion: CHAT_DAYS_AFTER_COMPLETION,
      reviewWindowDays: REVIEW_WINDOW_DAYS,
    },
  });
}
