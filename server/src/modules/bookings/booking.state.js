// The booking state machine (paper Fig. 2 and Table III). This is the only
// file allowed to change a booking's status (R4.3). Ownership ("is this my
// booking?") is checked by the services before they call transition().
import { PRICING_MODELS, ROLES } from '../../config/constants.js';
import { AppError, conflict, forbidden } from '../../utils/errors.js';

export const BOOKING_STATUS = Object.freeze({
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
  ON_THE_WAY: 'ON_THE_WAY',
  QUOTED: 'QUOTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
});

export const SYSTEM = 'system';
const S = BOOKING_STATUS;
const { CUSTOMER, PROVIDER, ADMIN } = ROLES;

export const ACTIVE_STATUSES = Object.freeze([S.PENDING, S.ACCEPTED, S.ON_THE_WAY, S.QUOTED, S.IN_PROGRESS]);
export const FINISHED_STATUSES = Object.freeze([S.REJECTED, S.EXPIRED, S.CANCELLED, S.COMPLETED]);
// R6.4: phone numbers and the exact address are shared only in these states.
export const CONTACT_VISIBLE_STATUSES = Object.freeze([S.ACCEPTED, S.ON_THE_WAY, S.QUOTED, S.IN_PROGRESS, S.COMPLETED]);
export const START_OTP_STATUSES = Object.freeze([S.ACCEPTED, S.ON_THE_WAY, S.QUOTED]);

const isInspection = (b) => b.service.pricingModel === PRICING_MODELS.INSPECTION;

function quoteGuard(b) {
  if (!isInspection(b)) throw new AppError(400, 'NOT_INSPECTION', 'Quotes are only used for inspection services');
}

function quoteUndecidedGuard(b) {
  if (!b.quote?.sentAt || b.quote.decision) throw conflict('QUOTE_ALREADY_DECIDED', 'This quote has already been answered');
}

// Approving a quote does not change the status (the job starts with the OTP),
// but the rule for when it is allowed lives here with the other rules.
export function assertQuoteAwaitingDecision(b) {
  if (b.status !== S.QUOTED) throw conflict('INVALID_TRANSITION', `There is no quote to answer on a ${b.status} booking`);
  quoteUndecidedGuard(b);
}

function startGuard(b) {
  if (!isInspection(b)) return;
  if (b.status !== S.QUOTED) throw conflict('QUOTE_REQUIRED', 'Send a quote before starting an inspection job');
  if (b.quote?.decision !== 'APPROVED') throw conflict('QUOTE_NOT_APPROVED', 'The customer has not approved the quote yet');
}

const TRANSITIONS = Object.freeze({
  accept: { from: [S.PENDING], to: S.ACCEPTED, by: [PROVIDER] },
  reject: { from: [S.PENDING], to: S.REJECTED, by: [PROVIDER] },
  expire: { from: [S.PENDING], to: S.EXPIRED, by: [SYSTEM] },
  cancel: { from: [S.PENDING, S.ACCEPTED, S.ON_THE_WAY], to: S.CANCELLED, by: [CUSTOMER, PROVIDER] },
  reschedule: { from: [S.PENDING, S.ACCEPTED], to: S.PENDING, by: [CUSTOMER] },
  depart: { from: [S.ACCEPTED], to: S.ON_THE_WAY, by: [PROVIDER] },
  sendQuote: { from: [S.ON_THE_WAY], to: S.QUOTED, by: [PROVIDER], guard: quoteGuard },
  start: { from: [S.ON_THE_WAY, S.QUOTED], to: S.IN_PROGRESS, by: [PROVIDER], guard: startGuard },
  rejectQuote: { from: [S.QUOTED], to: S.COMPLETED, by: [CUSTOMER], guard: quoteUndecidedGuard },
  complete: { from: [S.IN_PROGRESS], to: S.COMPLETED, by: [PROVIDER] },
  // Production edge cases (docs/EDGE_CASES.md):
  // the provider never turned up (EC-16)
  noShow: { from: [S.ACCEPTED, S.ON_THE_WAY], to: S.CANCELLED, by: [SYSTEM] },
  // one side was suspended, so open bookings cannot go ahead (EC-07)
  systemCancel: { from: [S.PENDING, S.ACCEPTED, S.ON_THE_WAY], to: S.CANCELLED, by: [SYSTEM] },
  // dispute resolution and stuck jobs (EC-17, EC-18)
  adminCancel: { from: [S.PENDING, S.ACCEPTED, S.ON_THE_WAY, S.QUOTED, S.IN_PROGRESS], to: S.CANCELLED, by: [ADMIN] },
  adminComplete: { from: [S.QUOTED, S.IN_PROGRESS], to: S.COMPLETED, by: [ADMIN] },
});

// Actions after which the provider's time is free again.
export const RELEASES_SLOTS = Object.freeze(new Set(['reject', 'expire', 'cancel', 'noShow', 'systemCancel', 'adminCancel']));
// Actions that end in COMPLETED (a payment is due).
export const COMPLETES = Object.freeze(new Set(['complete', 'rejectQuote', 'adminComplete']));

function historyEntry(booking, action, actor, note) {
  booking.history.push({
    status: booking.status,
    action,
    role: actor.role,
    by: actor.role === SYSTEM ? undefined : actor.id,
    note,
    at: actor.now ?? new Date(),
  });
}

// Throws the same errors transition() would, without changing anything.
export function assertCanTransition(booking, action, actor) {
  const t = TRANSITIONS[action];
  if (!t) throw new Error(`Unknown booking action: ${action}`);
  if (!t.by.includes(actor.role)) throw forbidden(`A ${actor.role} cannot ${action} a booking`);
  if (!t.from.includes(booking.status)) {
    throw conflict('INVALID_TRANSITION', `Cannot ${action} a booking that is ${booking.status}`);
  }
  t.guard?.(booking);
  return t;
}

export function transition(booking, action, actor, note) {
  const t = assertCanTransition(booking, action, actor);
  const from = booking.status;
  booking.status = t.to;
  historyEntry(booking, action, actor, note);
  return { from, to: t.to };
}

export function setInitialStatus(booking, actor) {
  booking.status = S.PENDING;
  historyEntry(booking, 'create', actor);
}

// For events that do not change the status (quote approved, OTP lock...).
export const recordEvent = (booking, action, actor, note) => historyEntry(booking, action, actor, note);
