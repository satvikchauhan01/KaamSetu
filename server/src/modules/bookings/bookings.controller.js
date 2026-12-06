import * as bookings from './bookings.service.js';
import * as actions from './booking.actions.js';
import { viewMany, viewOne } from './booking.view.js';

const id = (req) => req.valid.params.bookingId;
const reply = async (res, req, booking, status = 200) => res.status(status).json(await viewOne(booking, req.user));

export async function slots(req, res) {
  res.json(await bookings.getFreeSlots(req.valid.query, req.now));
}

export async function create(req, res) {
  await reply(res, req, await bookings.createBooking(req.user, req.valid.body, req.now), 201);
}

export async function list(req, res) {
  const { items, page, hasMore } = await bookings.listBookings(req.user, req.valid.query);
  res.json({ bookings: await viewMany(items, req.user), page, hasMore });
}

export async function get(req, res) {
  await reply(res, req, await bookings.loadBookingFor(req.user, id(req)));
}

export async function reschedule(req, res) {
  await reply(res, req, await bookings.rescheduleBooking(req.user, id(req), req.valid.body, req.now));
}

export async function accept(req, res) {
  await reply(res, req, await actions.accept(req.user, id(req), req.now));
}

export async function reject(req, res) {
  await reply(res, req, await actions.reject(req.user, id(req), req.valid.body.reason, req.now));
}

export async function cancel(req, res) {
  await reply(res, req, await actions.cancel(req.user, id(req), req.valid.body.reason, req.now));
}

export async function depart(req, res) {
  await reply(res, req, await actions.depart(req.user, id(req), req.now));
}

export async function sendQuote(req, res) {
  await reply(res, req, await actions.sendQuote(req.user, id(req), req.valid.body.items, req.now));
}

export async function approveQuote(req, res) {
  await reply(res, req, await actions.approveQuote(req.user, id(req), req.now));
}

export async function rejectQuote(req, res) {
  await reply(res, req, await actions.rejectQuote(req.user, id(req), req.now));
}

export async function otp(req, res) {
  res.json(await actions.getOtp(req.user, id(req)));
}

export async function start(req, res) {
  await reply(res, req, await actions.start(req.user, id(req), req.valid.body.otp, req.now));
}

export async function complete(req, res) {
  await reply(res, req, await actions.complete(req.user, id(req), req.valid.body.otp, req.now));
}
