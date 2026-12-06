import { PAGE_SIZE } from '../../config/constants.js';
import { conflict, notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { Review } from './review.model.js';
import { Provider } from '../providers/provider.model.js';
import { User } from '../auth/user.model.js';
import { recordAudit } from '../admin/audit.service.js';

export async function listForModeration({ hidden, page = 1 }) {
  const filter = hidden === undefined ? {} : { hidden };
  const rows = await Review.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE + 1).lean();
  const items = rows.slice(0, PAGE_SIZE);
  const providers = await Provider.find({ _id: { $in: items.map((r) => r.providerId) } }).select('userId').lean();
  const users = await User.find({ _id: { $in: [...items.map((r) => r.customerId), ...providers.map((p) => p.userId)] } })
    .select('name').lean();
  const nameOf = (id) => users.find((u) => u._id.equals(id))?.name;
  return {
    reviews: items.map((r) => ({
      id: String(r._id), bookingId: String(r.bookingId), rating: r.rating, comment: r.comment, hidden: r.hidden,
      moderation: r.moderation ?? null, createdAt: r.createdAt,
      customer: nameOf(r.customerId),
      provider: nameOf(providers.find((p) => p._id.equals(r.providerId))?.userId),
    })),
    page,
    hasMore: rows.length > PAGE_SIZE,
  };
}

// The review flag and the provider's rating sums change in one transaction, and
// the conditional update means a double click cannot subtract the rating twice.
async function setHidden(admin, reviewId, hidden, reason, now) {
  return inTransaction(async (session) => {
    const review = await Review.findOneAndUpdate(
      { _id: reviewId, hidden: !hidden },
      { $set: { hidden, moderation: { reason, at: now, by: admin.id } } },
      { session, returnDocument: 'after' },
    );
    if (!review) {
      if (!await Review.exists({ _id: reviewId }).session(session)) throw notFound('Review');
      throw conflict(hidden ? 'ALREADY_HIDDEN' : 'NOT_HIDDEN', hidden ? 'This review is already hidden' : 'This review is not hidden');
    }
    const sign = hidden ? -1 : 1;
    await Provider.updateOne(
      { _id: review.providerId },
      { $inc: { ratingSum: sign * review.rating, ratingCount: sign } },
      { session },
    );
    await recordAudit({
      actor: admin, action: hidden ? 'review.hide' : 'review.unhide', targetType: 'Review', targetId: review._id, meta: { reason },
    }, session);
    return review.toJSON();
  });
}

export const hideReview = (admin, id, reason, now) => setHidden(admin, id, true, reason, now);
export const unhideReview = (admin, id, reason, now) => setHidden(admin, id, false, reason, now);
