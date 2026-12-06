import { User } from '../auth/user.model.js';
import { completedAt } from '../bookings/bookings.service.js';
import { paymentFor } from './payments.service.js';

// Everything the invoice PDF needs, after the usual party/admin check.
export async function invoiceData(user, bookingId) {
  const { booking, payment } = await paymentFor(user, bookingId);
  const people = await User.find({ _id: { $in: [booking.customerId, booking.providerUserId] } }).select('name').lean();
  const name = (uid) => people.find((p) => p._id.equals(uid))?.name ?? '';
  return {
    booking,
    payment,
    customerName: name(booking.customerId),
    providerName: name(booking.providerUserId),
    completedAt: completedAt(booking),
  };
}
