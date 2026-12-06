import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AUTH_COOKIE } from '../config/constants.js';
import { User } from '../modules/auth/user.model.js';
import { unauthorized, forbidden } from '../utils/errors.js';

// Reads one cookie from a raw Cookie header (Socket.IO handshakes have no cookie-parser).
export function cookieFromHeader(header, name) {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

// Shared by HTTP requests and Socket.IO connections. Loads the user every time,
// so a deactivated account loses access at once. Returns null when not valid.
export async function userFromToken(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub).lean();
  if (!user || !user.active) return null;
  // Tokens issued before a password change, "log out everywhere" or suspension stop here (EC-03).
  if ((payload.ver ?? 0) !== (user.tokenVersion ?? 0)) return null;
  return { id: String(user._id), role: user.role, name: user.name };
}

function readToken(req) {
  if (req.cookies?.[AUTH_COOKIE]) return req.cookies[AUTH_COOKIE];
  // Bearer is accepted for evaluation scripts (k6); the browser client uses the cookie only.
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return null;
}

export async function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) throw unauthorized();
  const user = await userFromToken(token);
  if (!user) throw unauthorized('Your session has expired, please log in again');
  req.user = user;
  next();
}

// For routes open to guests that still remember who is logged in (the classifier).
// A missing or expired session is not an error here; the request just has no user.
export async function optionalAuth(req, res, next) {
  const user = await userFromToken(readToken(req));
  if (user) req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
