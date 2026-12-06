import { env } from '../../config/env.js';
import { AUTH_COOKIE, TOKEN_TTL_DAYS } from '../../config/constants.js';
import * as auth from './auth.service.js';
import * as account from './account.service.js';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: env.cookieSameSite,
  secure: env.cookieSecure,
  maxAge: TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  path: '/',
});

function sendSession(res, status, user) {
  res.cookie(AUTH_COOKIE, auth.signToken(user), cookieOptions());
  res.status(status).json({ user: user.toJSON() });
}

const clearSession = (res) => res.clearCookie(AUTH_COOKIE, { ...cookieOptions(), maxAge: undefined });

export async function register(req, res) {
  const user = await auth.register(req.valid.body);
  sendSession(res, 201, user);
}

export async function login(req, res) {
  const user = await auth.login(req.valid.body, req.now);
  sendSession(res, 200, user);
}

export function logout(req, res) {
  clearSession(res);
  res.status(204).end();
}

export async function logoutAll(req, res) {
  await account.logoutEverywhere(req.user.id);
  clearSession(res);
  res.status(204).end();
}

export async function me(req, res) {
  res.json(await auth.getMe(req.user.id));
}

export async function updateMe(req, res) {
  const user = await account.updateProfile(req.user.id, req.valid.body);
  res.json({ user: user.toJSON() });
}

export async function changePassword(req, res) {
  const user = await account.changePassword(req.user.id, req.valid.body);
  sendSession(res, 200, user); // this device stays logged in with a new token
}

export async function forgotPassword(req, res) {
  res.json(await account.forgotPassword(req.valid.body, req.now));
}

export async function resetPassword(req, res) {
  res.json(await account.resetPassword(req.valid.body, req.now));
}

export async function deleteMe(req, res) {
  await account.deleteAccount(req.user.id, req.valid.body, req.now);
  clearSession(res);
  res.status(204).end();
}
