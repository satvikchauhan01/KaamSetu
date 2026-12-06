import { EVENTS, subscribe } from '../../utils/events.js';
import { User } from '../auth/user.model.js';
import { bookingNotices } from './notifications.messages.js';
import { notify, notifyMessage } from './notifications.service.js';
import { sendEmail } from './email.adapter.js';
import { registerMoreNotificationHandlers } from './notifications.more.js';
import { msg } from '../../utils/message.js';

async function parties(booking) {
  const users = await User.find({ _id: { $in: [booking.customerId, booking.providerUserId] } }).select('name email').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return { customer: byId.get(String(booking.customerId)), provider: byId.get(String(booking.providerUserId)) };
}

async function onBookingChanged(event) {
  const { booking } = event;
  const people = await parties(booking);
  for (const n of bookingNotices(event, people)) {
    if (!n.user) continue;
    const link = `/bookings/${booking._id}`;
    await notify(n.user._id, { type: `booking.${event.action}`, title: n.title, body: n.body, link, bookingId: booking._id });
    if (n.email) await sendEmail({ to: n.user.email, subject: `KaamSetu: ${n.title.text}`, text: `${n.body.text}\n\nOpen the booking: ${link}` });
  }
}

async function onMessage({ message, booking }) {
  const recipient = message.senderRole === 'customer' ? booking.providerUserId : booking.customerId;
  const sender = await User.findById(message.senderId).select('name').lean();
  await notifyMessage(recipient, {
    bookingId: booking._id,
    title: msg('New message from {{name}}', { name: sender?.name ?? 'KaamSetu user' }),
    body: message.text.length > 120 ? `${message.text.slice(0, 117)}...` : message.text,
    link: `/bookings/${booking._id}`,
  });
}

let registered = false;

// Called once when the app is created; safe to call again.
export function registerNotificationHandlers() {
  if (registered) return;
  registered = true;
  subscribe(EVENTS.BOOKING_CHANGED, onBookingChanged);
  subscribe(EVENTS.MESSAGE_CREATED, onMessage);
  registerMoreNotificationHandlers();
}
