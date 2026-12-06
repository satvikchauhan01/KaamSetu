import { Server } from 'socket.io';
import { env } from '../../config/env.js';
import { AUTH_COOKIE } from '../../config/constants.js';
import { cookieFromHeader, userFromToken } from '../../middleware/auth.js';
import { EVENTS, subscribe } from '../../utils/events.js';
import { isObjectId } from '../../utils/mongo.js';
import { loadBookingFor } from '../bookings/bookings.service.js';

export const userRoom = (id) => `user:${id}`;
export const bookingRoom = (id) => `booking:${id}`;

// Live updates over Socket.IO (paper Section V-B). Sockets only *announce*
// changes; clients then re-read the booking over REST, so contact masking (R6.4)
// is applied per viewer exactly as before and never duplicated here.
export function attachRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrl, credentials: true },
    serveClient: false,
  });

  // Same httpOnly cookie as the REST API (R6.2); no token is ever sent by client code.
  io.use(async (socket, next) => {
    const token = cookieFromHeader(socket.handshake.headers.cookie, AUTH_COOKIE);
    const user = await userFromToken(token).catch(() => null);
    if (!user) return next(new Error('UNAUTHORIZED'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join(userRoom(user.id));

    // Joining a booking room needs the same right as reading the booking.
    socket.on('booking:join', async (bookingId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!isObjectId(bookingId)) return reply({ ok: false, error: 'INVALID_ID' });
      try {
        await loadBookingFor(user, bookingId);
        socket.join(bookingRoom(bookingId));
        reply({ ok: true });
      } catch {
        reply({ ok: false, error: 'NOT_FOUND' });
      }
    });
    socket.on('booking:leave', (bookingId) => socket.leave(bookingRoom(bookingId)));
  });

  const unsubscribe = [
    subscribe(EVENTS.BOOKING_CHANGED, ({ booking, action }) => {
      const id = String(booking._id);
      io.to(bookingRoom(id)).to(userRoom(booking.customerId)).to(userRoom(booking.providerUserId))
        .emit('booking:updated', { id, status: booking.status, action });
    }),
    subscribe(EVENTS.MESSAGE_CREATED, ({ message }) => {
      io.to(bookingRoom(message.bookingId)).emit('chat:message', message);
    }),
    subscribe(EVENTS.NOTIFICATION_CREATED, ({ userId, notification }) => {
      io.to(userRoom(userId)).emit('notification', notification);
    }),
    subscribe(EVENTS.PAYMENT_CHANGED, ({ payment }) => {
      io.to(bookingRoom(payment.bookingId)).emit('payment:updated', { bookingId: String(payment.bookingId), status: payment.status });
    }),
    // Revoked sessions lose their live connections at once (EC-03, EC-07). The
    // client reconnects with its new cookie if it still has a valid one.
    subscribe(EVENTS.SESSIONS_REVOKED, ({ userId }) => {
      io.in(userRoom(userId)).disconnectSockets(true);
    }),
    subscribe(EVENTS.ISSUE_CHANGED, ({ issue }) => {
      io.to(userRoom(issue.customerId)).to(userRoom(issue.providerUserId))
        .emit('issue:updated', { id: issue.id, bookingId: String(issue.bookingId), status: issue.status });
    }),
  ];

  return {
    io,
    async close() {
      unsubscribe.forEach((off) => off());
      await io.close();
    },
  };
}
