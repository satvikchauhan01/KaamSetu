import { inTransaction } from '../../utils/mongo.js';
import { publishBookingChange } from '../../utils/events.js';
import { Booking } from './booking.model.js';
import { BOOKING_STATUS, SYSTEM, transition } from './booking.state.js';
import { releaseUnits } from './slots.service.js';
import { Provider } from '../providers/provider.model.js';

// PENDING bookings the provider did not answer in time become EXPIRED and their
// slot is freed (paper Section V-C). Each booking is re-read inside its own
// transaction, so a provider accepting at the same moment cannot be overwritten:
// one of the two transactions hits a write conflict and retries with fresh data.
export async function expireStaleHolds(now = new Date(), limit = 100) {
  const stale = await Booking.find({ status: BOOKING_STATUS.PENDING, holdExpiresAt: { $lte: now } })
    .select('_id').limit(limit).lean();
  let expired = 0;
  for (const { _id } of stale) {
    const done = await inTransaction(async (session) => {
      const booking = await Booking.findById(_id).session(session);
      if (booking?.status !== BOOKING_STATUS.PENDING || !(booking.holdExpiresAt <= now)) return false;
      transition(booking, 'expire', { role: SYSTEM, now }, 'Provider did not respond in time');
      booking.holdExpiresAt = undefined;
      await releaseUnits({ bookingId: booking._id }, session);
      await booking.save({ session });
      await Provider.updateOne({ _id: booking.providerId }, { $inc: { 'stats.expired': 1 } }, { session });
      return booking;
    });
    if (done) {
      expired++;
      publishBookingChange(done, 'expire', { role: SYSTEM });
    }
  }
  return expired;
}
