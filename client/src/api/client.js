// Thin wrapper around fetch. The auth token is an httpOnly cookie the browser
// sends by itself (R6.2), so nothing here ever touches a token.
import { tk } from '../lib/i18nText.js';
import { apiPath } from '../lib/config.js';
export class ApiError extends Error {
  constructor(status, code, message, details, requestId) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

// A 401 on an ordinary call means the session ended (expired, logged out on
// another device, suspended). The AuthProvider listens and sends the user to the
// login page with a way back (EC-44). Auth calls answer 401 for other reasons.
export const SESSION_EXPIRED_EVENT = 'ks:session-expired';
const AUTH_PATHS = ['/auth/me', '/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password', '/auth/change-password'];

async function request(method, path, body, { form } = {}) {
  const init = { method, credentials: 'include', headers: {} };
  if (form) {
    init.body = form;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(apiPath(path), init);
  } catch {
    throw new ApiError(0, 'NETWORK', tk('Cannot reach the server. Check your internet connection and try again.'));
  }
  if (res.status === 204) return null;
  const requestId = res.headers.get('x-request-id') ?? undefined;
  const data = await res.json().catch(() => null);
  // A 5xx without our JSON error body means a proxy or gateway answered, not the API.
  if (!res.ok && !data?.error && res.status >= 500) {
    throw new ApiError(res.status, 'SERVER_UNREACHABLE', tk('The server is not responding. Please try again in a moment.'), undefined, requestId);
  }
  if (!res.ok) {
    const err = data?.error ?? {};
    if (res.status === 401 && !AUTH_PATHS.some((p) => path.startsWith(p))) {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError(res.status, err.code ?? 'UNKNOWN', err.message ?? tk('Something went wrong'), err.details, err.requestId ?? requestId);
  }
  return data;
}

const query = (params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const api = {
  get: (path, params) => request('GET', path + query(params)),
  post: (path, body) => request('POST', path, body ?? {}),
  patch: (path, body) => request('PATCH', path, body),
  put: (path, body) => request('PUT', path, body),
  del: (path, body) => request('DELETE', path, body),
  upload: (path, form) => request('POST', path, undefined, { form }),
};
