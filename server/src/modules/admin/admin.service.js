import { ROLES, VERIFICATION } from '../../config/constants.js';
import { notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { Provider } from '../providers/provider.model.js';
import { applyVerification } from '../providers/verification.state.js';
import { toLatLng } from '../providers/providers.service.js';
import { ProviderDocument } from '../documents/document.model.js';
import { User } from '../auth/user.model.js';
import { recordAudit } from './audit.service.js';
import { cancelOpenBookingsOf } from '../bookings/booking.admin.js';

export async function listProviders({ status, limit = 50 }) {
  const filter = status ? { 'verification.status': status } : {};
  const providers = await Provider.find(filter).sort({ updatedAt: -1 }).limit(limit);
  const ids = providers.map((p) => p._id);
  const [users, docs] = await Promise.all([
    User.find({ _id: { $in: providers.map((p) => p.userId) } }).lean(),
    ProviderDocument.find({ providerId: { $in: ids } }).sort({ createdAt: -1 }),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  return providers.map((p) => {
    const user = userById.get(String(p.userId));
    return {
      ...p.toJSON(),
      location: toLatLng(p.location),
      name: user?.name,
      phone: user?.phone,
      documents: docs.filter((d) => d.providerId.equals(p._id)).map((d) => d.toJSON()),
    };
  });
}

// action is 'approve' or 'reject'. The status change and the audit entry are
// written in one transaction, so there is never a review without a log line.
export async function reviewProvider(admin, providerId, action, note) {
  let revoked = null;
  const result = await inTransaction(async (session) => {
    const provider = await Provider.findById(providerId).session(session);
    if (!provider) throw notFound('Provider');
    const before = provider.verification.status;
    applyVerification(provider, action, { by: admin.id, note });
    await provider.save({ session });
    await recordAudit({
      actor: admin,
      action: `provider.${action}`,
      targetType: 'Provider',
      targetId: provider._id,
      meta: { from: before, to: provider.verification.status, note },
    }, session);
    revoked = before === VERIFICATION.VERIFIED ? provider : null;
    return provider.toJSON();
  });
  // A provider who loses verification cannot keep open bookings (EC-12).
  if (revoked) {
    await cancelOpenBookingsOf({ _id: revoked.userId, role: ROLES.PROVIDER }, 'The provider is no longer verified on KaamSetu.');
  }
  return result;
}
