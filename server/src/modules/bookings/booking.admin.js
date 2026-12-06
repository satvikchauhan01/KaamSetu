// Actions taken by the system or an admin rather than by the two parties:
// no-shows (EC-16), suspensions (EC-07), and stuck or disputed jobs (EC-17, EC-18).
// Status changes still go through transition() (R4.3) inside a transaction (R4.1).
import {
  NO_SHOW_GRACE_MINUTES, PAGE_SIZE, STUCK_IN_PROGRESS_HOURS, STUCK_QUOTE_HOURS,
} from '../../config/constants.js';
import { notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { publishBookingChange } from '../../utils/events.js';
import { logger } from '../../utils/logger.js';
import { Booking } from './booking.model.js';
import { BOOKING_STATUS, RELEASES_SLOTS, SYSTEM, transition } from './booking.state.js';
import { releaseUnits } from './slots.service.js';
import { Provider } from '../providers/provider.model.js';
import { recordAudit } from '../admin/audit.service.js';

const S = BOOKING_STATUS;
const HOUR = 60 * 60 * 1000;

async function actById(bookingId, action, actor, { note, apply } = {}) {
  const booking = await inTransaction(async (session) => {
    const b = await Booking.findById(bookingId).session(session);
    if (!b) throw notFound('Booking');
    transition(b, action, actor, note);
    if (RELEASES_SLOTS.has(action)) {
      await releaseUnits({ bookingId: b._id }, session);
      b.holdExpiresAt = undefined;
    }
    await apply?.(b, session);
    await b.save({ session });
    return b;
  });
  publishBookingChange(booking, action, actor);
  return booking;
}

const incStat = (providerId, field, session) =>
  Provider.updateOne({ _id: providerId }, { $inc: { [`stats.${field}`]: 1 } }, { session });

// Sweeps run every minute; a booking whose state changed in the meantime is skipped.
async function sweep(ids, run) {
  let done = 0;
  for (const id of ids) {
    try {
      await run(id);
      done++;
    } catch (err) {
      if (err.code !== 'INVALID_TRANSITION') logger.warn(`Sweep skipped booking ${id}: ${err.message}`);
    }
  }
  return done;
}

// The provider accepted but never started the job, and the booked time is long
// over: the customer is not left waiting forever, and the no-show counts
// against the provider's reliability (paper VI-B).
export async function markNoShows(now = new Date()) {
  const cutoff = new Date(now.getTime() - NO_SHOW_GRACE_MINUTES * 60000);
  const ids = (await Booking.find({ status: { $in: [S.ACCEPTED, S.ON_THE_WAY] }, endsAt: { $lte: cutoff } })
    .select('_id').limit(100).lean()).map((b) => b._id);
  return sweep(ids, (id) => actById(id, 'noShow', { role: SYSTEM, now }, {
    note: 'The provider did not start the job',
    apply: async (b, session) => {
      b.cancel = { by: SYSTEM, reason: 'The provider did not turn up', late: false };
      await incStat(b.providerId, 'noShows', session);
    },
  }));
}

// When a provider or customer is suspended, their open bookings cannot go ahead.
export async function cancelOpenBookingsOf(user, reason, now = new Date()) {
  const side = user.role === 'provider' ? 'providerUserId' : 'customerId';
  const ids = (await Booking.find({ [side]: user._id ?? user.id, status: { $in: [S.PENDING, S.ACCEPTED, S.ON_THE_WAY] } })
    .select('_id').lean()).map((b) => b._id);
  return sweep(ids, (id) => actById(id, 'systemCancel', { role: SYSTEM, now }, {
    note: reason,
    apply: (b) => { b.cancel = { by: SYSTEM, reason, late: false }; },
  }));
}

export async function adminCancel(admin, bookingId, reason, now) {
  return actById(bookingId, 'adminCancel', { ...admin, now }, {
    note: reason,
    apply: async (b, session) => {
      b.cancel = { by: 'admin', reason, late: false };
      await recordAudit({ actor: admin, action: 'booking.adminCancel', targetType: 'Booking', targetId: b._id, meta: { reason } }, session);
    },
  });
}

// Closes a job the parties cannot close themselves (finish OTP never given, or a
// quote never answered). An unanswered quote counts as declined: visit charge only.
export async function adminComplete(admin, bookingId, note, now) {
  return actById(bookingId, 'adminComplete', { ...admin, now }, {
    note,
    apply: async (b, session) => {
      if (b.quote?.sentAt && !b.quote.decision) {
        b.quote.decision = 'REJECTED';
        b.quote.decidedAt = now;
      }
      if (b.workStartedAt && !b.workEndedAt) b.workEndedAt = now;
      await incStat(b.providerId, 'completed', session);
      await recordAudit({ actor: admin, action: 'booking.adminComplete', targetType: 'Booking', targetId: b._id, meta: { note } }, session);
    },
  });
}

// Jobs that need a person to look at them.
export async function needsAttention(now = new Date(), { page = 1 } = {}) {
  const filter = {
    $or: [
      { status: S.IN_PROGRESS, endsAt: { $lte: new Date(now.getTime() - STUCK_IN_PROGRESS_HOURS * HOUR) } },
      { status: S.QUOTED, 'quote.decision': { $exists: false }, 'quote.sentAt': { $lte: new Date(now.getTime() - STUCK_QUOTE_HOURS * HOUR) } },
    ],
  };
  const rows = await Booking.find(filter).sort({ endsAt: 1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE + 1);
  return {
    bookings: rows.slice(0, PAGE_SIZE).map((b) => ({
      booking: b,
      reason: b.status === S.IN_PROGRESS
        ? `Still in progress ${STUCK_IN_PROGRESS_HOURS}+ hours after the booked end`
        : `Quote unanswered for ${STUCK_QUOTE_HOURS}+ hours`,
    })),
    hasMore: rows.length > PAGE_SIZE,
  };
}
