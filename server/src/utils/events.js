import { EventEmitter } from 'node:events';
import { logger } from './logger.js';

// In-process domain events. Services publish *after* their transaction commits
// (a transaction may retry, so publishing inside it could announce something twice).
// Listeners (notifications, Socket.IO) run on a later tick and their errors are
// logged, so a failing listener can never break the request that caused the event.
export const EVENTS = Object.freeze({
  BOOKING_CHANGED: 'booking.changed',
  MESSAGE_CREATED: 'message.created',
  NOTIFICATION_CREATED: 'notification.created',
  PAYMENT_CHANGED: 'payment.changed',
  REVIEW_CREATED: 'review.created',
  ISSUE_CHANGED: 'issue.changed',
  // Every old session is void (suspended, deleted, password changed or reset,
  // logged out everywhere): live socket connections are cut too.
  SESSIONS_REVOKED: 'user.sessionsRevoked',
});

const bus = new EventEmitter();
bus.setMaxListeners(50);
const inFlight = new Set();

export function publish(name, payload) {
  bus.emit(name, payload);
}

// Returns an unsubscribe function.
export function subscribe(name, handler) {
  const wrapped = (payload) => {
    const p = Promise.resolve()
      .then(() => handler(payload))
      .catch((err) => logger.error(`Event handler for ${name} failed`, err))
      .finally(() => inFlight.delete(p));
    inFlight.add(p);
  };
  bus.on(name, wrapped);
  return () => bus.off(name, wrapped);
}

// Waits until every running handler (and anything they publish) has finished. Used by tests.
export async function settled() {
  while (inFlight.size) await Promise.all([...inFlight]);
}

export const publishBookingChange = (booking, action, actor) =>
  publish(EVENTS.BOOKING_CHANGED, { booking, action, actor: { id: actor.id, role: actor.role } });
