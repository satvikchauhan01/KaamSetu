// Where each role lands after logging in.
export const homeFor = (role) => ({ provider: '/provider', admin: '/admin' }[role] ?? '/');

const BACKSLASH = String.fromCharCode(92);

// Only same-site paths are allowed after login, so a crafted ?next= link cannot
// send the user to another website (open redirect). A slash followed by a
// backslash is refused too, because browsers treat a backslash like a slash.
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/')) return null;
  if (next.startsWith('//') || next.startsWith(`/${BACKSLASH}`)) return null;
  if (next.startsWith('/login') || next.startsWith('/register')) return null;
  return next;
}
