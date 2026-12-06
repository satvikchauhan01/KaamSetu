import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, registerAs } from './helpers/factory.js';
import { MONDAY, MONDAY_8AM, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { AuditLog } from '../src/modules/admin/audit.model.js';

const { app, clock } = appWithClock();
let provider;
let customer;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app); // fixed service has a 7-day warranty
  customer = (await registerAs(app, 'customer')).agent;
});

const raise = (agent, body) => agent.post('/api/v1/issues').send(body);
const WARRANTY = 'The fan started wobbling again after two days';

async function finishRevisit(bookingId) {
  const url = `/api/v1/bookings/${bookingId}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  await provider.agent.post(`${url}/start`).send({ otp: (await customer.get(`${url}/otp`)).body.otp }).expect(200);
  await provider.agent.post(`${url}/complete`).send({ otp: (await customer.get(`${url}/otp`)).body.otp }).expect(200);
}

test('a warranty issue books a free revisit, and finishing it resolves the issue', async () => {
  const original = await completeBooking(customer, provider.agent, provider.fixed.id);
  const { body: issue } = await raise(customer, { bookingId: original, type: 'WARRANTY', description: WARRANTY }).expect(201);
  assert.equal(issue.status, 'OPEN');
  assert.equal((await raise(customer, { bookingId: original, type: 'COMPLAINT', description: 'Second issue here' }).expect(409)).body.error.code, 'ISSUE_ALREADY_OPEN');

  const { body } = await customer.post(`/api/v1/issues/${issue.id}/revisit`).send({ date: MONDAY, startUnit: 25 }).expect(201);
  assert.equal(body.issue.status, 'REVISIT_BOOKED');
  const revisit = (await customer.get(`/api/v1/bookings/${body.revisitBookingId}`).expect(200)).body;
  assert.equal(revisit.status, 'PENDING');
  assert.equal(revisit.service.pricePaise, 0);
  assert.equal(revisit.revisitOf, original);
  assert.equal(revisit.address.line1, 'Flat 4, Test Building', 'same address as the original job');

  await finishRevisit(body.revisitBookingId);
  await settled();
  assert.equal((await customer.get(`/api/v1/issues/${issue.id}`).expect(200)).body.status, 'RESOLVED');
  const payment = (await customer.get(`/api/v1/payments/${body.revisitBookingId}`).expect(200)).body;
  assert.deepEqual([payment.amountPaise, payment.status, payment.method], [0, 'PAID', 'NONE']);
  assert.equal((await customer.post('/api/v1/reviews').send({ bookingId: body.revisitBookingId, rating: 5 }).expect(409)).body.error.code, 'REVISIT_NOT_REVIEWABLE');
});

test('a declined revisit reopens the issue so the customer can pick another time', async () => {
  const original = await completeBooking(customer, provider.agent, provider.fixed.id);
  const { body: issue } = await raise(customer, { bookingId: original, type: 'WARRANTY', description: WARRANTY }).expect(201);
  const first = (await customer.post(`/api/v1/issues/${issue.id}/revisit`).send({ date: MONDAY, startUnit: 25 }).expect(201)).body;
  await provider.agent.post(`/api/v1/bookings/${first.revisitBookingId}/reject`).send({ reason: 'Busy' }).expect(200);
  await settled();
  const reopened = (await customer.get(`/api/v1/issues/${issue.id}`).expect(200)).body;
  assert.equal(reopened.status, 'OPEN');
  assert.equal(reopened.revisitBookingId, undefined);
  await customer.post(`/api/v1/issues/${issue.id}/revisit`).send({ date: MONDAY, startUnit: 28 }).expect(201);
});

test('a revisit into a taken slot fails and leaves the issue open', async () => {
  const original = await completeBooking(customer, provider.agent, provider.fixed.id);
  await book((await registerAs(app, 'customer')).agent, { serviceId: provider.fixed.id, startUnit: 30 }).expect(201);
  const { body: issue } = await raise(customer, { bookingId: original, type: 'WARRANTY', description: WARRANTY }).expect(201);
  const res = await customer.post(`/api/v1/issues/${issue.id}/revisit`).send({ date: MONDAY, startUnit: 30 }).expect(409);
  assert.equal(res.body.error.code, 'SLOT_TAKEN');
  assert.equal((await customer.get(`/api/v1/issues/${issue.id}`).expect(200)).body.status, 'OPEN');
});

test('warranty and complaint windows are enforced', async () => {
  const original = await completeBooking(customer, provider.agent, provider.fixed.id);
  clock.advanceMinutes(8 * 24 * 60);
  assert.equal((await raise(customer, { bookingId: original, type: 'WARRANTY', description: WARRANTY }).expect(409)).body.error.code, 'WARRANTY_EXPIRED');
  const complaint = await raise(customer, { bookingId: original, type: 'COMPLAINT', description: 'The provider left a mess behind' }).expect(201);
  await customer.post(`/api/v1/issues/${complaint.body.id}/revisit`).send({ date: '2026-11-11', startUnit: 25 }).expect(400);

  const noWarranty = (await provider.agent.post('/api/v1/providers/me/services')
    .send({ category: 'electrician', title: 'Socket check', pricingModel: 'FIXED', pricePaise: 9900, durationMinutes: 30, warrantyDays: 0 }).expect(201)).body;
  clock.t = new Date(MONDAY_8AM);
  const second = await completeBooking(customer, provider.agent, noWarranty.id, 30);
  assert.equal((await raise(customer, { bookingId: second, type: 'WARRANTY', description: WARRANTY }).expect(409)).body.error.code, 'NO_WARRANTY');
});

test('admins resolve issues with a note and an audit entry; others cannot', async () => {
  const original = await completeBooking(customer, provider.agent, provider.fixed.id);
  const { body: issue } = await raise(customer, { bookingId: original, type: 'COMPLAINT', description: 'The provider was rude to us' }).expect(201);
  await customer.post(`/api/v1/issues/${issue.id}/resolve`).send({ note: 'Done now' }).expect(403);
  assert.equal((await provider.agent.get('/api/v1/issues').expect(200)).body.issues.length, 1);
  const stranger = (await registerAs(app, 'customer')).agent;
  await stranger.get(`/api/v1/issues/${issue.id}`).expect(404);

  const { agent: admin } = await loginAsNewAdmin(app);
  const list = (await admin.get('/api/v1/issues').query({ status: 'OPEN' }).expect(200)).body.issues;
  assert.equal(list[0].job, 'Fan installation');
  await admin.post(`/api/v1/issues/${issue.id}/resolve`).send({}).expect(400);
  const done = await admin.post(`/api/v1/issues/${issue.id}/resolve`).send({ note: 'Spoke to both sides; provider apologised' }).expect(200);
  assert.equal(done.body.status, 'RESOLVED');
  assert.equal(await AuditLog.countDocuments({ action: 'issue.resolve', targetId: issue.id }), 1);
  await settled();
  const inbox = (await customer.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.equal(inbox[0].title, 'Issue resolved');
});
