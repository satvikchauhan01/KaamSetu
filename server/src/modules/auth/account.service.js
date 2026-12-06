// Account self-service: profile edits, password change and reset, "log out
// everywhere" and account deletion (docs/EDGE_CASES.md EC-03 to EC-06).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { BCRYPT_COST, RESET_TOKEN_MINUTES, ROLES } from '../../config/constants.js';
import { AppError, badRequest, conflict, unauthorized } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { EVENTS, publish } from '../../utils/events.js';
import { User } from './user.model.js';
import { Provider } from '../providers/provider.model.js';
import { Booking } from '../bookings/booking.model.js';
import { ACTIVE_STATUSES } from '../bookings/booking.state.js';
import { Payment } from '../payments/payment.model.js';
import { PAYMENT_STATUS } from '../payments/payment.state.js';
import { ProviderDocument } from '../documents/document.model.js';
import { documentsDir } from '../documents/upload.js';
import { sendEmail } from '../notifications/email.adapter.js';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function withPassword(userId, password) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized();
  if (!await bcrypt.compare(password, user.passwordHash)) {
    throw new AppError(400, 'WRONG_PASSWORD', 'Your current password is not correct');
  }
  return user;
}

export async function updateProfile(userId, patch) {
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  if (patch.email && patch.email !== user.email && await User.exists({ email: patch.email, _id: { $ne: user._id } })) {
    throw conflict('EMAIL_TAKEN', 'Another account already uses this e-mail address');
  }
  user.set(patch);
  await user.save();
  return user;
}

// Changing the password ends every other session; the caller gets a fresh token.
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await withPassword(userId, currentPassword);
  if (await bcrypt.compare(newPassword, user.passwordHash)) {
    throw badRequest('Choose a password different from the current one');
  }
  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  user.tokenVersion += 1;
  await user.save();
  publish(EVENTS.SESSIONS_REVOKED, { userId: String(user._id) });
  return user;
}

export async function logoutEverywhere(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  publish(EVENTS.SESSIONS_REVOKED, { userId: String(userId) });
}

// Always answers the same way, so this cannot be used to find out which phone
// numbers are registered. Only accounts with an e-mail address can reset (EC-05).
export async function forgotPassword({ phone }, now) {
  const user = await User.findOne({ phone, active: true });
  if (user?.email) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, {
      $set: { passwordReset: { hash: sha256(token), expiresAt: new Date(now.getTime() + RESET_TOKEN_MINUTES * 60000) } },
    });
    const link = `${env.clientUrl}/reset-password?token=${token}`;
    await sendEmail({
      to: user.email,
      subject: 'Reset your KaamSetu password',
      text: `Someone asked to reset the password for your KaamSetu account.\n\nOpen this link within ${RESET_TOKEN_MINUTES} minutes:\n${link}\n\nIf this was not you, ignore this e-mail.`,
    });
  }
  return { message: 'If this account has an e-mail address, a reset link has been sent to it.' };
}

// Single use: the stored hash is removed, and every existing session ends.
export async function resetPassword({ token, newPassword }, now) {
  const user = await User.findOne({ 'passwordReset.hash': sha256(token), 'passwordReset.expiresAt': { $gt: now }, active: true });
  if (!user) throw new AppError(400, 'RESET_TOKEN_INVALID', 'This reset link is invalid or has expired. Ask for a new one.');
  await User.updateOne({ _id: user._id }, {
    $set: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_COST), 'login.failed': 0 },
    $unset: { passwordReset: 1, 'login.lockedUntil': 1 },
    $inc: { tokenVersion: 1 },
  });
  publish(EVENTS.SESSIONS_REVOKED, { userId: String(user._id) });
  return { message: 'Password changed. You can log in now.' };
}

// Right to erasure (India's DPDP Act). Bookings and reviews stay for the other
// party's records, but now point at an anonymous "Deleted user" (EC-06).
export async function deleteAccount(userId, { password }, now) {
  const user = await withPassword(userId, password);
  if (user.role === ROLES.ADMIN) throw new AppError(403, 'FORBIDDEN', 'Admin accounts are removed by another admin');
  const side = user.role === ROLES.PROVIDER ? 'providerUserId' : 'customerId';
  const [activeJobs, unpaid] = await Promise.all([
    Booking.exists({ [side]: user._id, status: { $in: ACTIVE_STATUSES } }),
    Payment.exists({ [side]: user._id, status: { $ne: PAYMENT_STATUS.PAID } }),
  ]);
  if (activeJobs || unpaid) {
    throw conflict('ACCOUNT_HAS_OPEN_WORK', 'Finish or cancel your open bookings and settle unpaid jobs before deleting the account');
  }
  const provider = await Provider.findOne({ userId: user._id });
  const docs = provider ? await ProviderDocument.find({ providerId: provider._id }) : [];
  await inTransaction(async (session) => {
    // updateOne skips the phone format check on purpose: the placeholder frees the
    // real number for a new account and can never log in.
    await User.updateOne({ _id: user._id }, {
      $set: {
        name: 'Deleted user', phone: `deleted-${user._id}`, active: false, deletedAt: now,
        passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 4),
      },
      $unset: { email: 1, passwordReset: 1, suspendReason: 1 },
      $inc: { tokenVersion: 1 },
    }, { session });
    if (provider) {
      await Provider.updateOne({ _id: provider._id }, { $set: { active: false, bio: '', area: '' }, $unset: { location: 1 } }, { session });
      await ProviderDocument.deleteMany({ providerId: provider._id }, { session });
    }
  });
  for (const d of docs) fs.promises.unlink(path.join(documentsDir, path.basename(d.storedName))).catch(() => {});
  publish(EVENTS.SESSIONS_REVOKED, { userId: String(user._id) });
}
