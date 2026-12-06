import { User } from '../auth/user.model.js';
import { Provider } from '../providers/provider.model.js';
import { Booking } from '../bookings/booking.model.js';
import { Payment } from '../payments/payment.model.js';
import { Issue } from '../issues/issue.model.js';
import { Review } from '../reviews/review.model.js';
import { Classification } from '../classifier/classification.model.js';
import { addDays, platformDate } from '../../utils/time.js';

export const STATS_DAYS = 14;
const DAYS_BACK = 6; // today and the 6 days before it, then the next 7 days

const countBy = (rows) => Object.fromEntries(rows.map((r) => [r._id ?? 'none', r.n]));

// Numbers for the admin overview. Every figure is counted from the database at
// request time; nothing is estimated or made up (Rule Book R8.1).
export async function adminStats(now) {
  const today = platformDate(now);
  const from = addDays(today, -DAYS_BACK);
  const to = addDays(from, STATS_DAYS - 1);

  const [users, providers, bookings, perDay, byCategory, paid, issues, reviews, classifier] = await Promise.all([
    User.aggregate([{ $match: { deletedAt: { $exists: false } } }, { $group: { _id: '$role', n: { $sum: 1 } } }]),
    Provider.aggregate([{ $group: { _id: '$verification.status', n: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Booking.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      { $group: { _id: '$date', n: { $sum: 1 } } },
    ]),
    Booking.aggregate([{ $group: { _id: '$service.category', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Payment.aggregate([{ $match: { status: 'PAID' } }, { $group: { _id: '$method', n: { $sum: 1 }, paise: { $sum: '$amountPaise' } } }]),
    Issue.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Review.aggregate([{ $group: { _id: null, n: { $sum: 1 }, sum: { $sum: '$rating' } } }]),
    Classification.aggregate([{
      $group: {
        _id: '$method',
        n: { $sum: 1 },
        chosen: { $sum: { $cond: [{ $ifNull: ['$chosenCategory', false] }, 1, 0] } },
        agreed: { $sum: { $cond: [{ $and: [{ $ifNull: ['$chosenCategory', false] }, { $eq: ['$chosenCategory', '$category'] }] }, 1, 0] } },
      },
    }]),
  ]);

  const dayCounts = countBy(perDay);
  const reviewRow = reviews[0];
  return {
    generatedAt: now.toISOString(),
    users: countBy(users),
    providers: countBy(providers),
    bookings: {
      byStatus: countBy(bookings),
      perDay: Array.from({ length: STATS_DAYS }, (_, i) => {
        const date = addDays(from, i);
        return { date, count: dayCounts[date] ?? 0, today: date === today };
      }),
      byCategory: byCategory.filter((r) => r._id).map((r) => ({ category: r._id, count: r.n })),
    },
    payments: {
      paidCount: paid.reduce((s, r) => s + r.n, 0),
      paidPaise: paid.reduce((s, r) => s + r.paise, 0),
      byMethod: Object.fromEntries(paid.map((r) => [r._id ?? 'NONE', { count: r.n, paise: r.paise }])),
    },
    issues: countBy(issues),
    reviews: { count: reviewRow?.n ?? 0, average: reviewRow?.n ? Math.round((reviewRow.sum / reviewRow.n) * 10) / 10 : null },
    classifier: Object.fromEntries(classifier.map((r) => [r._id, { requests: r.n, chosen: r.chosen, agreed: r.agreed }])),
  };
}
