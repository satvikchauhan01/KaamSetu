import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth } from '../api/endpoints.js';
import { SESSION_EXPIRED_EVENT } from '../api/client.js';

const AuthContext = createContext(null);

// Holds who is logged in. The session itself is the httpOnly cookie; this only
// mirrors what /auth/me says (R6.2: no tokens in browser storage).
export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, providerId: null, ready: false, expired: false });

  const refresh = useCallback(async () => {
    try {
      const me = await auth.me();
      setState({ user: me.user, providerId: me.providerId ?? null, ready: true, expired: false });
      return me.user;
    } catch {
      setState((s) => ({ user: null, providerId: null, ready: true, expired: s.expired }));
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Any API call that answers 401 ends the session here too (EC-44). Pages behind
  // RequireRole then redirect to /login?next=..., and the login page says why.
  useEffect(() => {
    const onExpired = () => setState((s) => (s.user ? { user: null, providerId: null, ready: true, expired: true } : s));
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const value = useMemo(() => ({
    ...state,
    refresh,
    // Both return the logged-in user, so callers can redirect by role.
    async login(phone, password) {
      await auth.login({ phone, password });
      return refresh();
    },
    async register(body) {
      await auth.register(body);
      return refresh();
    },
    async logout() {
      await auth.logout().catch(() => {});
      setState({ user: null, providerId: null, ready: true, expired: false });
    },
    // After "log out everywhere", a deleted account or a password reset.
    forget() {
      setState({ user: null, providerId: null, ready: true, expired: false });
    },
    updateUser(user) {
      setState((s) => ({ ...s, user }));
    },
  }), [state, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
