import * as chat from './chat.service.js';

export async function list(req, res) {
  res.json(await chat.listMessages(req.user, req.valid.params.bookingId, req.valid.query, req.now));
}

export async function send(req, res) {
  res.status(201).json(await chat.sendMessage(req.user, req.valid.params.bookingId, req.valid.body.text, req.now));
}
