// Time-dependent booking rules: hold expiry, rescheduling and OTP lockout.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY_8AM, TUESDAY, appWithClock, assertSlotInvariants, book, setupProvider } from './helpers/booking.js';
import { SlotLock } from '../src/modules/bookings/slotLock.model.js';
import { Booking } from '../src/modules/bookings/booking.model.js';
import { expireStaleHolds } from '../src/modules/bookings/expiry.service.js';

const { app, clock } = appWithClock();
let provider;
let customer;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  customer = (await registerAs(app, 'customer')).agent;
});

test('unanswered requests expire after 15 minutes and free the slot', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  assert.equal(await expireStaleHolds(clock.t), 0, 'nothing expires early');

  clock.advanceMinutes(16);
  const late = await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(409);
  assert.equal(late.body.error.code, 'HOLD_EXPIRED');
  assert.equal((await Booking.findById(b.id)).status, 'PENDING', 'the refused accept changed nothing');

  assert.equal(await expireStaleHolds(clock.t), 1);
  const expired = await customer.get(`/api/v1/bookings/${b.id}`).expect(200);
  assert.equal(expired.body.status, 'EXPIRED');
  assert.equal(await SlotLock.countDocuments({ bookingId: b.id }), 0);
  assert.equal(await expireStaleHolds(clock.t), 0, 'running again does nothing');
  await assertSlotInvariants();
});

test('reschedule moves the locks and asks the provider to accept again', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, date: TUESDAY, startUnit: 21 }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  const res = await customer.post(`/api/v1/bookings/${b.id}/reschedule`).send({ date: TUESDAY, startUnit: 22 }).expect(200);
  assert.equal(res.body.status, 'PENDING');
  assert.equal(res.body.rescheduleCount, 1);
  // Overlapping its own old slot works because the old locks go first in the same transaction.
  const units = (await SlotLock.find({ bookingId: b.id }).lean()).map((l) => [l.unit, l.state]).sort();
  assert.deepEqual(units, [[22, 'HELD'], [23, 'HELD']]);
  await assertSlotInvariants();
});

test('a failed reschedule leaves the booking exactly as it was', async () => {
  const { body: mine } = await book(customer, { serviceId: provider.fixed.id, date: TUESDAY, startUnit: 21 }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${mine.id}/accept`).expect(200);
  const other = (await registerAs(app, 'customer')).agent;
  await book(other, { serviceId: provider.fixed.id, date: TUESDAY, startUnit: 25 }).expect(201);

  const res = await customer.post(`/api/v1/bookings/${mine.id}/reschedule`).send({ date: TUESDAY, startUnit: 24 }).expect(409);
  assert.equal(res.body.error.code, 'SLOT_TAKEN');
  assert.ok(res.body.error.details.nextFreeSlot);
  const after = await Booking.findById(mine.id);
  assert.equal(after.status, 'ACCEPTED');
  assert.equal(after.startUnit, 21);
  const locks = await SlotLock.find({ bookingId: mine.id }).lean();
  assert.deepEqual(locks.map((l) => [l.unit, l.state]).sort(), [[21, 'CONFIRMED'], [22, 'CONFIRMED']]);
  await assertSlotInvariants();
});

test('rescheduling closes two hours before the job', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  clock.advanceMinutes(45); // 08:45, job at 10:30
  const res = await customer.post(`/api/v1/bookings/${b.id}/reschedule`).send({ date: TUESDAY, startUnit: 21 }).expect(409);
  assert.equal(res.body.error.code, 'TOO_LATE_TO_RESCHEDULE');
});

test('five wrong OTPs lock the booking for ten minutes', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  const { otp } = (await customer.get(`${url}/otp`).expect(200)).body;
  const wrong = String((Number(otp) + 1) % 10000).padStart(4, '0');

  for (let i = 0; i < 4; i++) await provider.agent.post(`${url}/start`).send({ otp: wrong }).expect(400);
  const locked = await provider.agent.post(`${url}/start`).send({ otp: wrong }).expect(429);
  assert.equal(locked.body.error.code, 'OTP_LOCKED');
  await provider.agent.post(`${url}/start`).send({ otp }).expect(429);

  clock.advanceMinutes(11);
  const ok = await provider.agent.post(`${url}/start`).send({ otp }).expect(200);
  assert.equal(ok.body.status, 'IN_PROGRESS');
});

test('OTP attempts are not used up when the booking is in the wrong state', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  for (let i = 0; i < 6; i++) {
    await provider.agent.post(`/api/v1/bookings/${b.id}/start`).send({ otp: '0000' }).expect(409);
  }
  assert.equal((await Booking.findById(b.id)).otp.attempts, 0);
});
