import { REVIEW_WINDOW_DAYS, ROLES, VERIFICATION } from '../../config/constants.js';
import { AppError, conflict, notFound } from '../../utils/errors.js';
import { EVENTS, publish } from '../../utils/events.js';
import { inTransaction } from '../../utils/mongo.js';
import { Review } from './review.model.js';
import { User } from '../auth/user.model.js';
import { Provider } from '../providers/provider.model.js';
import { ratingSummary } from '../providers/providers.service.js';
import { loadBookingFor } from '../bookings/bookings.service.js';
import { BOOKING_STATUS } from '../bookings/booking.state.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// "Asha Kulkarni" -> "Asha K." so public reviews do not show full names.
const shortName = (name = '') => {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${last[0]}.` : first || 'Customer';
};

export async function createReview(user, { bookingId, rating, comment }, now) {
  if (user.role !== ROLES.CUSTOMER) throw new AppError(403, 'FORBIDDEN', 'Only the customer can review a booking');
  const booking = await loadBookingFor(user, bookingId);
  if (booking.status !== BOOKING_STATUS.COMPLETED) throw conflict('NOT_COMPLETED', 'You can review a job once it is completed');
  // Free warranty revisits are not reviewed, so ratings reflect paid jobs only.
  if (booking.revisitOf) throw conflict('REVISIT_NOT_REVIEWABLE', 'Warranty revisits are not reviewed separately');
  const endedAt = booking.workEndedAt ?? booking.history.at(-1)?.at;
  if (now.getTime() - new Date(endedAt).getTime() > REVIEW_WINDOW_DAYS * DAY_MS) {
    throw conflict('REVIEW_WINDOW_CLOSED', `Reviews can be written within ${REVIEW_WINDOW_DAYS} days of the job`);
  }

  try {
    const review = await inTransaction(async (session) => {
      const [r] = await Review.create([{
        bookingId: booking._id, customerId: user.id, providerId: booking.providerId, rating, comment,
      }], { session });
      // Sums, not averages, so the Bayesian rating in Phase 6 is exact (paper eq. 3).
      await Provider.updateOne({ _id: booking.providerId }, { $inc: { ratingSum: rating, ratingCount: 1 } }, { session });
      return r;
    });
    publish(EVENTS.REVIEW_CREATED, { review: review.toJSON(), booking });
    return review.toJSON();
  } catch (err) {
    if (err?.code === 11000) throw conflict('ALREADY_REVIEWED', 'You have already reviewed this booking');
    throw err;
  }
}

export async function getReviewForBooking(user, bookingId) {
  const booking = await loadBookingFor(user, bookingId);
  const review = await Review.findOne({ bookingId: booking._id });
  return { review: review ? review.toJSON() : null };
}

export async function listProviderReviews(providerId, { limit = 20 } = {}) {
  const provider = await Provider.findOne({ _id: providerId, active: true, 'verification.status': VERIFICATION.VERIFIED });
  if (!provider) throw notFound('Provider');
  const reviews = await Review.find({ providerId, hidden: { $ne: true } }).sort({ createdAt: -1 }).limit(limit).lean();
  const names = await User.find({ _id: { $in: reviews.map((r) => r.customerId) } }).select('name').lean();
  const nameOf = (id) => shortName(names.find((n) => n._id.equals(id))?.name);
  return {
    rating: ratingSummary(provider),
    reviews: reviews.map((r) => ({
      id: String(r._id), rating: r.rating, comment: r.comment, customer: nameOf(r.customerId), createdAt: r.createdAt,
    })),
  };
}
