// Reliability factor inputs (paper VI-B): acceptance rate a and cancellation rate c
// over a provider's last RELIABILITY_WINDOW decided requests.
//
// The paper does not define the denominators, so (docs/PAPER_SYNC.md row 15):
// - a request counts as "decided" once the provider accepted it, rejected it, or let it expire;
//   requests the customer withdrew before an answer say nothing about the provider;
// - a = accepted / decided;
// - c = (provider cancellations + no-shows) / accepted.
// Providers with fewer than RELIABILITY_MIN_REQUESTS decided requests get the platform average.
import { RELIABILITY_MIN_REQUESTS, RELIABILITY_WINDOW, VERIFICATION } from '../../config/constants.js';
import { Booking } from '../bookings/booking.model.js';
import { BOOKING_STATUS } from '../bookings/booking.state.js';
import { Provider } from '../providers/provider.model.js';

const rates = (decided, accepted, bad) => ({
  acceptanceRate: decided ? accepted / decided : 0,
  cancellationRate: accepted ? Math.min(1, bad / accepted) : 0,
});

// Platform average from the running counters kept since Phase 2. With no decided
// requests anywhere yet, every provider gets the same neutral value, which does not
// change their order.
export async function platformReliability() {
  const [t] = await Provider.aggregate([
    { $match: { 'verification.status': VERIFICATION.VERIFIED } },
    {
      $group: {
        _id: null,
        accepted: { $sum: '$stats.accepted' },
        rejected: { $sum: '$stats.rejected' },
        expired: { $sum: '$stats.expired' },
        bad: { $sum: { $add: [{ $ifNull: ['$stats.cancelledByProvider', 0] }, { $ifNull: ['$stats.noShows', 0] }] } },
      },
    },
  ]);
  const decided = t ? t.accepted + t.rejected + t.expired : 0;
  if (!decided) return { acceptanceRate: 0.5, cancellationRate: 0, fromPlatform: true };
  return { ...rates(decided, t.accepted, t.bad), fromPlatform: true };
}

// One aggregation for all candidates: Map(providerId -> { acceptanceRate, cancellationRate, decided, fromPlatform }).
export async function reliabilityFor(providerIds, platform) {
  const rows = await Booking.aggregate([
    { $match: { providerId: { $in: providerIds }, status: { $ne: BOOKING_STATUS.PENDING } } },
    {
      $project: {
        providerId: 1,
        createdAt: 1,
        accepted: { $in: ['accept', '$history.action'] },
        refused: { $or: [{ $in: ['reject', '$history.action'] }, { $in: ['expire', '$history.action'] }] },
        bad: { $or: [{ $eq: ['$cancel.by', 'provider'] }, { $in: ['noShow', '$history.action'] }] },
      },
    },
    { $match: { $or: [{ accepted: true }, { refused: true }] } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$providerId', recent: { $push: { accepted: '$accepted', bad: '$bad' } } } },
    { $project: { recent: { $slice: ['$recent', RELIABILITY_WINDOW] } } },
  ]);
  const out = new Map();
  for (const id of providerIds) out.set(String(id), platform);
  for (const r of rows) {
    if (r.recent.length < RELIABILITY_MIN_REQUESTS) continue;
    const accepted = r.recent.filter((x) => x.accepted).length;
    const bad = r.recent.filter((x) => x.accepted && x.bad).length;
    out.set(String(r._id), { ...rates(r.recent.length, accepted, bad), decided: r.recent.length, fromPlatform: false });
  }
  return out;
}
