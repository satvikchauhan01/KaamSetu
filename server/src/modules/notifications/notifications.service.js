import { NOTIFICATION_PAGE_SIZE } from '../../config/constants.js';
import { notFound } from '../../utils/errors.js';
import { EVENTS, publish } from '../../utils/events.js';
import { Notification } from './notification.model.js';
import { isMsg } from '../../utils/message.js';

// title and body may be plain strings or msg() values; a msg() keeps its template
// so the client can translate it.
function content(title, body) {
  const i18n = isMsg(title) || isMsg(body)
    ? { title: title.template ?? undefined, body: body?.template ?? undefined, vars: { ...title.vars, ...body?.vars } }
    : undefined;
  return { title: title.text ?? title, body: body?.text ?? body ?? '', ...(i18n && { i18n }) };
}

export async function notify(userId, { type, title, body = '', link = '', bookingId }) {
  const n = await Notification.create({ userId, type, link, bookingId, ...content(title, body) });
  publish(EVENTS.NOTIFICATION_CREATED, { userId: String(userId), notification: n.toJSON() });
  return n;
}

// Chat messages update one unread "new messages" notice per booking instead of
// adding a new line for every message.
export async function notifyMessage(userId, { bookingId, title, body, link }) {
  const n = await Notification.findOneAndUpdate(
    { userId, bookingId, type: 'message', readAt: { $exists: false } },
    { $set: { ...content(title, body), link }, $setOnInsert: { userId, bookingId, type: 'message' } },
    { upsert: true, returnDocument: 'after' },
  );
  publish(EVENTS.NOTIFICATION_CREATED, { userId: String(userId), notification: n.toJSON() });
  return n;
}

export async function listNotifications(userId, { limit = NOTIFICATION_PAGE_SIZE, unreadOnly = false } = {}) {
  const filter = { userId, ...(unreadOnly && { readAt: { $exists: false } }) };
  const [items, unread] = await Promise.all([
    Notification.find(filter).sort({ updatedAt: -1 }).limit(limit),
    Notification.countDocuments({ userId, readAt: { $exists: false } }),
  ]);
  return { notifications: items.map((n) => n.toJSON()), unread };
}

export async function markRead(userId, notificationId, now) {
  const n = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { readAt: now } },
    { returnDocument: 'after' },
  );
  if (!n) throw notFound('Notification');
  return n.toJSON();
}

export async function markAllRead(userId, now) {
  const res = await Notification.updateMany({ userId, readAt: { $exists: false } }, { $set: { readAt: now } });
  return { updated: res.modifiedCount };
}
