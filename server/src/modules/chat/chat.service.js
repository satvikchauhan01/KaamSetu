import { CHAT_DAYS_AFTER_COMPLETION, MAX_MESSAGE_LENGTH, MESSAGE_PAGE_SIZE, ROLES } from '../../config/constants.js';
import { AppError, conflict } from '../../utils/errors.js';
import { EVENTS, publish } from '../../utils/events.js';
import { Message } from './message.model.js';
import { loadBookingFor } from '../bookings/bookings.service.js';
import { ACTIVE_STATUSES, BOOKING_STATUS, CONTACT_VISIBLE_STATUSES } from '../bookings/booking.state.js';
import { redactContacts } from '../../utils/redact.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Chat is open while the job is live and for a week after it is completed
// (for follow-up questions or warranty). Rejected, expired and cancelled
// bookings keep their history but take no new messages.
export function chatOpen(booking, now) {
  if (ACTIVE_STATUSES.includes(booking.status)) return true;
  if (booking.status !== BOOKING_STATUS.COMPLETED) return false;
  const endedAt = booking.workEndedAt ?? booking.history.at(-1)?.at ?? booking.updatedAt;
  return now.getTime() - new Date(endedAt).getTime() <= CHAT_DAYS_AFTER_COMPLETION * DAY_MS;
}

export const messageView = (m) => ({
  id: String(m._id),
  bookingId: String(m.bookingId),
  senderId: String(m.senderId),
  senderRole: m.senderRole,
  text: m.text,
  redacted: Boolean(m.redacted),
  createdAt: m.createdAt,
});

// Newest page first from the database, returned oldest-first for display.
// `before` (a message id) loads the page before it.
export async function listMessages(user, bookingId, { before, limit = MESSAGE_PAGE_SIZE }, now) {
  const booking = await loadBookingFor(user, bookingId);
  const filter = { bookingId: booking._id };
  if (before) {
    const anchor = await Message.findOne({ _id: before, bookingId: booking._id }).lean();
    if (anchor) filter.createdAt = { $lt: anchor.createdAt };
  }
  const page = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();
  return { messages: page.reverse().map(messageView), hasMore: page.length === limit, open: chatOpen(booking, now) };
}

export async function sendMessage(user, bookingId, text, now) {
  const booking = await loadBookingFor(user, bookingId);
  // Admins can read a chat (for disputes) but never write in it.
  if (![ROLES.CUSTOMER, ROLES.PROVIDER].includes(user.role)) {
    throw new AppError(403, 'FORBIDDEN', 'Only the customer and the provider can write here');
  }
  if (!chatOpen(booking, now)) throw conflict('CHAT_CLOSED', 'Chat is closed for this booking');
  // Before acceptance, contact details are removed before the message is stored (EC-19).
  const clean = CONTACT_VISIBLE_STATUSES.includes(booking.status) ? { text, redacted: false } : redactContacts(text);
  const message = await Message.create({
    bookingId: booking._id, senderId: user.id, senderRole: user.role,
    text: clean.text.slice(0, MAX_MESSAGE_LENGTH), redacted: clean.redacted,
  });
  const view = messageView(message);
  publish(EVENTS.MESSAGE_CREATED, { message: view, booking });
  return view;
}
