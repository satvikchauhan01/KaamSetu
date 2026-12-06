// What providers and customers do to an existing booking. Every status change
// goes through transition() (R4.3) inside a transaction (R4.1).
import { LATE_CANCEL_MINUTES, OTP_LOCK_MINUTES, OTP_MAX_ATTEMPTS, ROLES } from '../../config/constants.js';
import { AppError, conflict } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { publishBookingChange } from '../../utils/events.js';
import { deriveOtp, otpMatches } from '../../utils/otp.js';
import { platformDate } from '../../utils/time.js';
import { Booking } from './booking.model.js';
import {
  BOOKING_STATUS, RELEASES_SLOTS, START_OTP_STATUSES, assertCanTransition, assertQuoteAwaitingDecision,
  recordEvent, transition,
} from './booking.state.js';
import { confirmUnits, releaseUnits } from './slots.service.js';
import { loadBookingFor } from './bookings.service.js';
import { Provider } from '../providers/provider.model.js';

const incStat = (providerId, field, session) =>
  Provider.updateOne({ _id: providerId }, { $inc: { [`stats.${field}`]: 1 } }, { session });

async function act(user, bookingId, action, now, { note, apply } = {}) {
  const booking = await inTransaction(async (session) => {
    const b = await loadBookingFor(user, bookingId, session);
    transition(b, action, { ...user, now }, note);
    if (RELEASES_SLOTS.has(action)) {
      await releaseUnits({ bookingId: b._id }, session);
      b.holdExpiresAt = undefined;
    }
    await apply?.(b, session);
    await b.save({ session });
    return b;
  });
  publishBookingChange(booking, action, user); // only after the commit
  return booking;
}

export const accept = (user, id, now) => act(user, id, 'accept', now, {
  apply: async (b, session) => {
    // Throwing here aborts the transaction, so the in-memory transition is discarded.
    if (b.holdExpiresAt && b.holdExpiresAt <= now) {
      throw conflict('HOLD_EXPIRED', 'This request expired before it was accepted');
    }
    await confirmUnits(b._id, session);
    b.holdExpiresAt = undefined;
    await incStat(b.providerId, 'accepted', session);
  },
});

export const reject = (user, id, reason, now) => act(user, id, 'reject', now, {
  note: reason,
  apply: (b, session) => incStat(b.providerId, 'rejected', session),
});

export const cancel = (user, id, reason, now) => act(user, id, 'cancel', now, {
  note: reason,
  apply: async (b, session) => {
    // Late means "within 2 hours before the start". A customer cancelling after the
    // start time because the provider has not arrived is not late (EC-16).
    const lateWindow = now.getTime() >= b.startsAt.getTime() - LATE_CANCEL_MINUTES * 60 * 1000;
    const afterStart = now.getTime() >= b.startsAt.getTime();
    const late = lateWindow && !(user.role === ROLES.CUSTOMER && afterStart);
    b.cancel = { by: user.role, reason, late };
    if (user.role === ROLES.PROVIDER) await incStat(b.providerId, 'cancelledByProvider', session);
  },
});

export const depart = (user, id, now) => act(user, id, 'depart', now, {
  apply: (b) => {
    if (platformDate(now) !== b.date) throw conflict('NOT_TODAY', 'You can start the trip only on the booking date');
  },
});

export const sendQuote = (user, id, items, now) => act(user, id, 'sendQuote', now, {
  apply: (b) => {
    b.quote = { items, totalPaise: items.reduce((sum, i) => sum + i.amountPaise, 0), sentAt: now };
  },
});

export const rejectQuote = (user, id, now) => act(user, id, 'rejectQuote', now, {
  note: 'Quote rejected; visit charge only',
  apply: async (b, session) => {
    b.quote.decision = 'REJECTED';
    b.quote.decidedAt = now;
    await incStat(b.providerId, 'completed', session);
  },
});

export async function approveQuote(user, id, now) {
  const booking = await inTransaction(async (session) => {
    const b = await loadBookingFor(user, id, session);
    if (user.role !== ROLES.CUSTOMER) throw new AppError(403, 'FORBIDDEN', 'Only the customer can approve a quote');
    assertQuoteAwaitingDecision(b);
    b.quote.decision = 'APPROVED';
    b.quote.decidedAt = now;
    recordEvent(b, 'approveQuote', { ...user, now });
    await b.save({ session });
    return b;
  });
  publishBookingChange(booking, 'approveQuote', user);
  return booking;
}

// Wrong OTPs are counted with an atomic $inc outside the transaction, so a
// failed attempt is remembered even though the action itself is refused (R6.5).
async function checkOtp(booking, purpose, entered, now) {
  if (booking.otp?.lockedUntil && booking.otp.lockedUntil > now) {
    throw new AppError(429, 'OTP_LOCKED', 'Too many wrong OTPs. Try again in a few minutes');
  }
  if (otpMatches(String(booking._id), purpose, entered)) {
    if (booking.otp?.attempts) await Booking.updateOne({ _id: booking._id }, { $set: { 'otp.attempts': 0 } });
    return;
  }
  const after = await Booking.findOneAndUpdate(
    { _id: booking._id }, { $inc: { 'otp.attempts': 1 } }, { returnDocument: 'after' },
  );
  if (after.otp.attempts >= OTP_MAX_ATTEMPTS) {
    const lockedUntil = new Date(now.getTime() + OTP_LOCK_MINUTES * 60 * 1000);
    await Booking.updateOne({ _id: booking._id }, { $set: { 'otp.attempts': 0, 'otp.lockedUntil': lockedUntil } });
    throw new AppError(429, 'OTP_LOCKED', `Too many wrong OTPs. Try again in ${OTP_LOCK_MINUTES} minutes`);
  }
  throw new AppError(400, 'OTP_INVALID', 'The OTP is not correct', { attemptsLeft: OTP_MAX_ATTEMPTS - after.otp.attempts });
}

async function withOtp(user, id, action, purpose, otp, now, apply) {
  const current = await loadBookingFor(user, id);
  // Check the transition first so a wrong-state request does not use up OTP attempts.
  assertCanTransition(current, action, user);
  await checkOtp(current, purpose, otp, now);
  return act(user, id, action, now, { apply });
}

export const start = (user, id, otp, now) => withOtp(user, id, 'start', 'start', otp, now, (b) => {
  b.workStartedAt = now;
});

export const complete = (user, id, otp, now) => withOtp(user, id, 'complete', 'finish', otp, now, async (b, session) => {
  b.workEndedAt = now;
  await incStat(b.providerId, 'completed', session);
});

export async function getOtp(user, id) {
  const booking = await loadBookingFor(user, id);
  if (START_OTP_STATUSES.includes(booking.status)) return { purpose: 'start', otp: deriveOtp(String(booking._id), 'start') };
  if (booking.status === BOOKING_STATUS.IN_PROGRESS) return { purpose: 'finish', otp: deriveOtp(String(booking._id), 'finish') };
  throw conflict('NO_OTP', `There is no OTP for a booking that is ${booking.status}`);
}
