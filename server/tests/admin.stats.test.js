// GET /api/v1/admin/stats: the admin overview counts real records only.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, registerAs } from './helpers/factory.js';
import { MONDAY, MONDAY_8AM, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';

const { app, clock } = appWithClock();
let provider;
let customer;
let admin;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  customer = await registerAs(app, 'customer');
  admin = (await loginAsNewAdmin(app)).agent;
});

test('only admins can read the stats', async () => {
  await customer.agent.get('/api/v1/admin/stats').expect(403);
  await provider.agent.get('/api/v1/admin/stats').expect(403);
});

test('an empty platform reports zeros, not made-up numbers', async () => {
  await clearDb();
  const fresh = (await loginAsNewAdmin(app)).agent;
  const { body } = await fresh.get('/api/v1/admin/stats').expect(200);
  assert.deepEqual(body.users, { admin: 1 });
  assert.deepEqual(body.bookings.byStatus, {});
  assert.equal(body.bookings.perDay.length, 14);
  assert.ok(body.bookings.perDay.every((d) => d.count === 0));
  assert.equal(body.payments.paidPaise, 0);
  assert.equal(body.reviews.average, null);
});

test('counts users, providers, bookings, payments and classifier choices', async () => {
  await completeBooking(customer.agent, provider.agent, provider.fixed.id, 21);
  await book(customer.agent, { serviceId: provider.fixed.id, startUnit: 27 }).expect(201);

  const { body: c } = await customer.agent.post('/api/v1/classify').send({ text: 'ceiling fan is not working' }).expect(200);
  await customer.agent.post(`/api/v1/classify/${c.id}/choice`).send({ category: 'electrician' }).expect(200);
  await settled();

  const { body } = await admin.get('/api/v1/admin/stats').expect(200);
  assert.equal(body.users.customer, 1);
  assert.equal(body.users.provider, 1);
  assert.equal(body.users.admin, 1);
  assert.equal(body.providers.VERIFIED, 1);
  assert.deepEqual(body.bookings.byStatus, { COMPLETED: 1, PENDING: 1 });
  const today = body.bookings.perDay.find((d) => d.today);
  assert.equal(today.date, MONDAY);
  assert.equal(today.count, 2);
  assert.equal(body.bookings.perDay.indexOf(today), 6); // a week back, a week ahead
  assert.deepEqual(body.bookings.byCategory, [{ category: 'electrician', count: 2 }]);
  assert.equal(body.payments.paidCount, 0);

  const methods = Object.values(body.classifier);
  assert.equal(methods.reduce((s, m) => s + m.requests, 0), 1);
  assert.equal(methods.reduce((s, m) => s + m.chosen, 0), 1);
});
