import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, makeReadyProvider, registerAs } from './helpers/factory.js';
import {
  MONDAY, MONDAY_8AM, PUNE, SUNDAY, TUESDAY, appWithClock, assertSlotInvariants, book, setupProvider,
} from './helpers/booking.js';
import { SlotLock } from '../src/modules/bookings/slotLock.model.js';
import { Provider } from '../src/modules/providers/provider.model.js';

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

test('free slots respect working hours, lead time and existing locks', async () => {
  const before = await customer.get('/api/v1/bookings/slots').query({ serviceId: provider.fixed.id, date: MONDAY }).expect(200);
  assert.equal(before.body.workUnits, 2);
  assert.deepEqual(before.body.starts, Array.from({ length: 17 }, (_, i) => 18 + i)); // 09:00 .. 17:00
  await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  const after = await customer.get('/api/v1/bookings/slots').query({ serviceId: provider.fixed.id, date: MONDAY }).expect(200);
  assert.ok([20, 21, 22].every((u) => !after.body.starts.includes(u)));
  assert.ok(after.body.starts.includes(23));
  const sunday = await customer.get('/api/v1/bookings/slots').query({ serviceId: provider.fixed.id, date: SUNDAY }).expect(200);
  assert.deepEqual(sunday.body.starts, []);
});

test('creating a booking holds the slot and masks contact details', async () => {
  const res = await book(customer, { serviceId: provider.fixed.id, startUnit: 21, notes: 'Fan makes noise' }).expect(201);
  assert.equal(res.body.status, 'PENDING');
  assert.equal(res.body.timeLabel, '10:30 to 11:30');
  assert.equal(new Date(res.body.holdExpiresAt).getTime(), MONDAY_8AM.getTime() + 15 * 60 * 1000);
  assert.equal(res.body.provider.phone, undefined, 'provider phone hidden before acceptance');
  assert.equal(res.body.service.pricePaise, 29900);

  const asProvider = await provider.agent.get(`/api/v1/bookings/${res.body.id}`).expect(200);
  assert.deepEqual(asProvider.body.address, { locality: 'Shivajinagar', city: 'Pune' });
  assert.equal(asProvider.body.customer.phone, undefined);

  const locks = await SlotLock.find({ bookingId: res.body.id }).lean();
  assert.deepEqual(locks.map((l) => [l.unit, l.state]).sort(), [[21, 'HELD'], [22, 'HELD']]);
  assert.equal((await Provider.findById(provider.provider._id)).stats.requests, 1);
});

test('booking rules: dates, hours, lead time, area and roles', async () => {
  const cases = [
    [{ date: '2026-11-01' }, 'TOO_SOON'],
    [{ date: '2026-12-20' }, 'TOO_FAR_AHEAD'],
    [{ date: '2027-02-30' }, 'BAD_DATE'],
    [{ date: SUNDAY }, 'OUTSIDE_HOURS'],
    [{ startUnit: 35 }, 'OUTSIDE_HOURS'], // 17:30 + 60 min ends after 18:00
    [{ startUnit: 16 }, 'TOO_SOON'], // 08:00 now + 30 min lead time
    [{ location: { lat: PUNE.lat + 0.3, lng: PUNE.lng } }, 'OUT_OF_AREA'],
  ];
  for (const [input, code] of cases) {
    const res = await book(customer, { serviceId: provider.fixed.id, ...input }).expect(400);
    assert.equal(res.body.error.code, code, JSON.stringify(input));
  }
  await book(provider.agent, { serviceId: provider.fixed.id }).expect(403);
  await customer.post('/api/v1/bookings').send({ serviceId: provider.fixed.id }).expect(400);
  const unverified = await makeReadyProvider(app, { verified: false });
  const res = await book(customer, { serviceId: unverified.offering.id }).expect(404);
  assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
});

test('a taken slot returns 409 with the next free slot', async () => {
  await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  const other = (await registerAs(app, 'customer')).agent;
  const res = await book(other, { serviceId: provider.fixed.id, startUnit: 21 }).expect(409);
  assert.equal(res.body.error.code, 'SLOT_TAKEN');
  assert.deepEqual(res.body.error.details.nextFreeSlot, { date: MONDAY, startUnit: 23, label: '11:30' });
});

test('fixed job: accept, depart, start and finish with OTPs', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await customer.get(`${url}/otp`).expect(409);

  const accepted = await provider.agent.post(`${url}/accept`).expect(200);
  assert.equal(accepted.body.status, 'ACCEPTED');
  assert.equal(accepted.body.address.line1, 'Flat 4, Test Building', 'provider sees full address after acceptance');
  assert.ok(accepted.body.customer.phone);
  assert.ok((await customer.get(url).expect(200)).body.provider.phone, 'customer sees provider phone after acceptance');
  assert.ok((await SlotLock.find({ bookingId: b.id })).every((l) => l.state === 'CONFIRMED'));

  await provider.agent.post(`${url}/depart`).expect(200);
  const { body: startOtp } = await customer.get(`${url}/otp`).expect(200);
  assert.equal(startOtp.purpose, 'start');
  assert.match(startOtp.otp, /^\d{4}$/);
  const wrong = String((Number(startOtp.otp) + 1) % 10000).padStart(4, '0');
  const bad = await provider.agent.post(`${url}/start`).send({ otp: wrong }).expect(400);
  assert.equal(bad.body.error.details.attemptsLeft, 4);
  await provider.agent.post(`${url}/start`).send({ otp: startOtp.otp }).expect(200);

  const { body: finishOtp } = await customer.get(`${url}/otp`).expect(200);
  assert.equal(finishOtp.purpose, 'finish');
  assert.notEqual(finishOtp.otp, startOtp.otp);
  await provider.agent.post(`${url}/complete`).send({ otp: startOtp.otp }).expect(400);
  const done = await provider.agent.post(`${url}/complete`).send({ otp: finishOtp.otp }).expect(200);
  assert.equal(done.body.status, 'COMPLETED');
  assert.deepEqual(done.body.history.map((h) => h.action), ['create', 'accept', 'depart', 'start', 'complete']);
  const stats = (await Provider.findById(provider.provider._id)).stats;
  assert.equal(stats.accepted, 1);
  assert.equal(stats.completed, 1);
  await assertSlotInvariants();
});

test('the trip can start only on the booking date', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, date: TUESDAY }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  const res = await provider.agent.post(`/api/v1/bookings/${b.id}/depart`).expect(409);
  assert.equal(res.body.error.code, 'NOT_TODAY');
});

test('inspection job: quote must be sent and approved before work starts', async () => {
  const { body: b } = await book(customer, { serviceId: provider.inspection.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  const otp = (await customer.get(`${url}/otp`).expect(200)).body.otp;

  assert.equal((await provider.agent.post(`${url}/start`).send({ otp }).expect(409)).body.error.code, 'QUOTE_REQUIRED');
  const quoted = await provider.agent.post(`${url}/quote`)
    .send({ items: [{ label: 'New MCB', amountPaise: 45000 }, { label: 'Labour', amountPaise: 20000 }] }).expect(200);
  assert.equal(quoted.body.status, 'QUOTED');
  assert.equal(quoted.body.quote.totalPaise, 65000);
  assert.equal((await provider.agent.post(`${url}/start`).send({ otp }).expect(409)).body.error.code, 'QUOTE_NOT_APPROVED');

  await customer.post(`${url}/quote/approve`).expect(200);
  await customer.post(`${url}/quote/approve`).expect(409);
  const started = await provider.agent.post(`${url}/start`).send({ otp }).expect(200);
  assert.equal(started.body.status, 'IN_PROGRESS');
});

test('a rejected quote closes the job with the visit charge only', async () => {
  const { body: b } = await book(customer, { serviceId: provider.inspection.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  await provider.agent.post(`${url}/quote`).send({ items: [{ label: 'Rewiring', amountPaise: 300000 }] }).expect(200);
  const res = await customer.post(`${url}/quote/reject`).expect(200);
  assert.equal(res.body.status, 'COMPLETED');
  assert.equal(res.body.quote.decision, 'REJECTED');
});

test('quotes are refused for fixed-price jobs', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  await provider.agent.post(`/api/v1/bookings/${b.id}/depart`).expect(200);
  const res = await provider.agent.post(`/api/v1/bookings/${b.id}/quote`)
    .send({ items: [{ label: 'Extra', amountPaise: 100 }] }).expect(400);
  assert.equal(res.body.error.code, 'NOT_INSPECTION');
});

test('reject and cancel free the slot; late cancellations are flagged', async () => {
  const { body: first } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${first.id}/reject`).send({ reason: 'Busy' }).expect(200);
  const { body: second } = await book(customer, { serviceId: provider.fixed.id }).expect(201);

  await customer.post(`/api/v1/bookings/${second.id}/cancel`).send({}).expect(400);
  clock.advanceMinutes(60); // 09:00, job at 10:30 is within 2 hours
  const cancelled = await customer.post(`/api/v1/bookings/${second.id}/cancel`).send({ reason: 'Fixed it myself' }).expect(200);
  assert.equal(cancelled.body.status, 'CANCELLED');
  assert.equal(cancelled.body.cancel.late, true);

  const { body: third } = await book(customer, { serviceId: provider.fixed.id, date: TUESDAY }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${third.id}/accept`).expect(200);
  const byProvider = await provider.agent.post(`/api/v1/bookings/${third.id}/cancel`).send({ reason: 'Unwell' }).expect(200);
  assert.equal(byProvider.body.cancel.late, false);
  const stats = (await Provider.findById(provider.provider._id)).stats;
  assert.deepEqual([stats.rejected, stats.cancelledByProvider], [1, 1]);
  await assertSlotInvariants();
});

test('only the parties can see or act on a booking', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  const stranger = (await registerAs(app, 'customer')).agent;
  await stranger.get(url).expect(404);
  await stranger.post(`${url}/cancel`).send({ reason: 'not mine' }).expect(404);
  const otherProvider = await makeReadyProvider(app);
  await otherProvider.agent.post(`${url}/accept`).expect(404);
  await customer.post(`${url}/accept`).expect(403);
  await provider.agent.get(`${url}/otp`).expect(403);
  const { agent: admin } = await loginAsNewAdmin(app);
  const asAdmin = await admin.get(url).expect(200);
  assert.ok(asAdmin.body.customer.phone);
  await admin.post(`${url}/accept`).expect(403);
});

test('lists show upcoming and past bookings for each side', async () => {
  const { body: a } = await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  await book(customer, { serviceId: provider.fixed.id, startUnit: 25 }).expect(201);
  await customer.post(`/api/v1/bookings/${a.id}/cancel`).send({ reason: 'Changed plan' }).expect(200);
  const upcoming = await customer.get('/api/v1/bookings').query({ scope: 'upcoming' }).expect(200);
  assert.equal(upcoming.body.bookings.length, 1);
  const past = await customer.get('/api/v1/bookings').query({ scope: 'past' }).expect(200);
  assert.equal(past.body.bookings[0].status, 'CANCELLED');
  const forProvider = await provider.agent.get('/api/v1/bookings').expect(200);
  assert.equal(forProvider.body.bookings.length, 2);
});
