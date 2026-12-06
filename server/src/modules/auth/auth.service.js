import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import {
  BCRYPT_COST, LOGIN_LOCK_MINUTES, MAX_LOGIN_FAILURES, ROLES, TOKEN_TTL_DAYS,
} from '../../config/constants.js';
import { AppError, unauthorized } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { User } from './user.model.js';
import { createProviderProfile, findProviderByUser } from '../providers/providers.service.js';

// Compared against when the phone is unknown, so a wrong phone and a wrong
// password take the same time and phones cannot be probed by timing.
const DUMMY_HASH = bcrypt.hashSync('kaamsetu-timing-equaliser', BCRYPT_COST);
const INVALID = () => new AppError(401, 'INVALID_CREDENTIALS', 'Phone number or password is wrong');

// `ver` ties the token to the user's tokenVersion (EC-03).
export function signToken(user) {
  return jwt.sign({ sub: String(user._id ?? user.id), role: user.role, ver: user.tokenVersion ?? 0 }, env.jwtSecret, {
    expiresIn: `${TOKEN_TTL_DAYS}d`,
  });
}

export async function register({ name, phone, email, password, role, language }) {
  const existing = await User.exists({ phone });
  if (existing) throw new AppError(409, 'PHONE_TAKEN', 'An account with this phone number already exists');
  if (email && await User.exists({ email: email.toLowerCase() })) {
    throw new AppError(409, 'EMAIL_TAKEN', 'An account with this e-mail address already exists');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  // A provider account and its profile are created together or not at all.
  return inTransaction(async (session) => {
    const [user] = await User.create([{ name, phone, email, passwordHash, role, language }], { session });
    if (role === ROLES.PROVIDER) await createProviderProfile(user._id, session);
    return user;
  });
}

// Per-account lockout on top of the per-IP rate limit, so one account cannot be
// guessed at from many addresses (EC-02). A locked account says so plainly:
// telling a real user why they cannot log in matters more than hiding that the
// phone number is registered.
export async function login({ phone, password }, now) {
  const user = await User.findOne({ phone }).select('+passwordHash');
  if (!user || !user.active) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw INVALID();
  }
  if (user.login?.lockedUntil && user.login.lockedUntil > now) {
    const minutes = Math.ceil((user.login.lockedUntil - now) / 60000);
    throw new AppError(429, 'ACCOUNT_LOCKED', `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }
  if (!await bcrypt.compare(password, user.passwordHash)) {
    const after = await User.findOneAndUpdate({ _id: user._id }, { $inc: { 'login.failed': 1 } }, { returnDocument: 'after' });
    if (after.login.failed >= MAX_LOGIN_FAILURES) {
      await User.updateOne({ _id: user._id }, {
        $set: { 'login.failed': 0, 'login.lockedUntil': new Date(now.getTime() + LOGIN_LOCK_MINUTES * 60000) },
      });
    }
    throw INVALID();
  }
  if (user.login?.failed || user.login?.lockedUntil) {
    await User.updateOne({ _id: user._id }, { $set: { 'login.failed': 0 }, $unset: { 'login.lockedUntil': 1 } });
  }
  return user;
}

export async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  const result = { user: user.toJSON() };
  if (user.role === ROLES.PROVIDER) {
    const provider = await findProviderByUser(user._id);
    result.providerId = provider ? String(provider._id) : null;
  }
  return result;
}
