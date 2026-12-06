import { EVENTS, subscribe } from '../../utils/events.js';
import { ensurePayment } from './payments.service.js';
import { COMPLETES } from '../bookings/booking.state.js';

let registered = false;

// A payment is created as soon as a job is completed, so the customer sees
// what they owe straight away. ensurePayment() also runs on first access in
// case this event was ever missed.
export function registerPaymentHandlers() {
  if (registered) return;
  registered = true;
  subscribe(EVENTS.BOOKING_CHANGED, async ({ booking, action }) => {
    if (COMPLETES.has(action)) await ensurePayment(booking);
  });
}
