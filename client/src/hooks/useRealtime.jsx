import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './useAuth.jsx';
import { API_ORIGIN } from '../lib/config.js';

const RealtimeContext = createContext({ socket: null, connected: false });

// One Socket.IO connection while someone is logged in. The browser sends the
// httpOnly session cookie itself, so no token is handled here (R6.2).
export function RealtimeProvider({ children }) {
  const { user, refresh } = useAuth();
  const [state, setState] = useState({ socket: null, connected: false });
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // Keyed on the user id: a new login gets a new connection, a profile refresh does not.
  useEffect(() => {
    if (!user) return undefined;
    // Behind Vercel (no VITE_API_URL), /socket.io is forwarded by a rewrite, and rewrites
    // cannot carry WebSockets: start on long-polling, which works through it, and let
    // Socket.IO try the upgrade (it stays on polling if the upgrade fails). Talking to
    // the API directly, WebSocket first is fine.
    const transports = API_ORIGIN ? ['websocket', 'polling'] : ['polling', 'websocket'];
    const opts = { withCredentials: true, transports };
    const socket = API_ORIGIN ? io(API_ORIGIN, opts) : io(opts);
    setState({ socket, connected: false });
    socket.on('connect', () => setState({ socket, connected: true }));
    socket.on('disconnect', async (reason) => {
      setState({ socket, connected: false });
      // The server ends sockets when a session is revoked (EC-48). Socket.IO does not
      // reconnect by itself then: check the session first and reconnect only if it is still valid.
      if (reason === 'io server disconnect') {
        const still = await refreshRef.current();
        if (still && still.id === user.id) socket.connect();
      }
    });
    return () => {
      socket.close();
      setState({ socket: null, connected: false });
    };
  }, [user?.id]);

  return <RealtimeContext.Provider value={state}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);

// Listens to one server event; the newest handler is always used without re-subscribing.
export function useSocketEvent(event, handler) {
  const { socket } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return undefined;
    const listener = (data) => ref.current(data);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [socket, event]);
}

// Joins a booking's room while the page is open, and again after a reconnect.
export function useBookingRoom(bookingId) {
  const { socket, connected } = useRealtime();
  useEffect(() => {
    if (!socket || !connected || !bookingId) return undefined;
    socket.emit('booking:join', bookingId);
    return () => socket.emit('booking:leave', bookingId);
  }, [socket, connected, bookingId]);
}
