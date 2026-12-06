// Admin user management: find users, suspend and reactivate them (EC-07).
import { PAGE_SIZE, ROLES } from '../../config/constants.js';
import { AppError, conflict, notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { EVENTS, publish } from '../../utils/events.js';
import { User } from '../auth/user.model.js';
import { cancelOpenBookingsOf } from '../bookings/booking.admin.js';
import { recordAudit } from './audit.service.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers({ role, q, status, page = 1 }) {
  const filter = { deletedAt: { $exists: false } };
  if (role) filter.role = role;
  if (status === 'suspended') filter.active = false;
  if (status === 'active') filter.active = true;
  if (q) {
    const digits = q.replace(/\D/g, '');
    filter.$or = [{ name: new RegExp(escapeRegex(q.trim()), 'i') }, ...(digits.length >= 3 ? [{ phone: new RegExp(`^${digits}`) }] : [])];
  }
  const rows = await User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE + 1);
  return { users: rows.slice(0, PAGE_SIZE).map((u) => u.toJSON()), page, hasMore: rows.length > PAGE_SIZE };
}

// Suspension ends every session at once (token version), cuts live sockets, and
// cancels the user's open bookings so nobody travels to a job that cannot happen.
export async function suspendUser(admin, userId, reason, now) {
  const user = await inTransaction(async (session) => {
    const u = await User.findById(userId).session(session);
    if (!u || u.deletedAt) throw notFound('User');
    if (u.role === ROLES.ADMIN) throw new AppError(403, 'CANNOT_SUSPEND_ADMIN', 'Admin accounts cannot be suspended here');
    if (!u.active) throw conflict('ALREADY_SUSPENDED', 'This account is already suspended');
    u.set({ active: false, suspendedAt: now, suspendReason: reason, tokenVersion: u.tokenVersion + 1 });
    await u.save({ session });
    await recordAudit({ actor: admin, action: 'user.suspend', targetType: 'User', targetId: u._id, meta: { reason } }, session);
    return u;
  });
  publish(EVENTS.SESSIONS_REVOKED, { userId: String(user._id) });
  const cancelledBookings = await cancelOpenBookingsOf(user, 'The other account was suspended by KaamSetu.', now);
  return { user: user.toJSON(), cancelledBookings };
}

export async function reactivateUser(admin, userId, note) {
  return inTransaction(async (session) => {
    const u = await User.findById(userId).session(session);
    if (!u || u.deletedAt) throw notFound('User');
    if (u.active) throw conflict('NOT_SUSPENDED', 'This account is not suspended');
    u.active = true;
    u.suspendedAt = undefined;
    u.suspendReason = undefined;
    await u.save({ session });
    await recordAudit({ actor: admin, action: 'user.reactivate', targetType: 'User', targetId: u._id, meta: { note } }, session);
    return { user: u.toJSON() };
  });
}
