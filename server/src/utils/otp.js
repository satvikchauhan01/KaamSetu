import crypto from 'node:crypto';
import { env } from '../config/env.js';

// OTPs are derived, never stored (R6.5): HMAC(secret, bookingId:purpose) -> 4 digits.
// The server can show the customer their OTP and check the provider's entry
// without the code ever sitting in the database.
export function deriveOtp(bookingId, purpose) {
  const digest = crypto.createHmac('sha256', env.otpSecret).update(`${bookingId}:${purpose}`).digest();
  return String(digest.readUInt32BE(0) % 10000).padStart(4, '0');
}

export function otpMatches(bookingId, purpose, entered) {
  const expected = Buffer.from(deriveOtp(bookingId, purpose));
  const given = Buffer.from(String(entered ?? '').padStart(4, '0').slice(0, 4));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}
