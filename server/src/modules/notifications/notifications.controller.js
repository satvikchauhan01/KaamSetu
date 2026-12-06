import * as notifications from './notifications.service.js';

export async function list(req, res) {
  res.json(await notifications.listNotifications(req.user.id, req.valid.query));
}

export async function readAll(req, res) {
  res.json(await notifications.markAllRead(req.user.id, req.now));
}

export async function readOne(req, res) {
  res.json(await notifications.markRead(req.user.id, req.valid.params.notificationId, req.now));
}
