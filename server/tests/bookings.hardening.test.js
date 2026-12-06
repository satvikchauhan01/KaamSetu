// Booking edge cases: slot hoarding, reschedule spam, no-shows, cancellations
// after the start time, locations outside India (docs/EDGE_CASES.md EC-10, EC-14 to EC-16).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY, MONDAY_8AM, PUNE, TUESDAY, appWithClock, assertSlotInvariants, book, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { markNoShows } from '../src/modules/bookings/booking.admin.js';
import { Provider } from '../src/modules/providers/provider.model.js';

const { app, clock } = appWithClock();
let provider;
let customer;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  customer = (await registerAs(app, 'customer')).agent;
});

test('one customer can hold at most two unanswered requests with a provider and five in all', async () => {
  await book(customer, { serviceId: provider.fixed.id, startUnit: 20 }).expect(201);
  await book(customer, { serviceId: provider.fixed.id, startUnit: 24 }).expect(201);
  const third = await book(customer, { serviceId: provider.fixed.id, startUnit: 28 }).expect(409);
  assert.equal(third.body.error.code, 'TOO_MANY_PENDING_WITH_PROVIDER');

  const others = [await setupProvider(app), await setupProvider(app)];
  await book(customer, { serviceId: others[0].fixed.id, startUnit: 20 }).expect(201);
  await book(customer, { serviceId: others[0].fixed.id, startUnit: 24 }).expect(201);
  await book(customer, { serviceId: others[1].fixed.id, startUnit: 20 }).expect(201);
  const sixth = await book(customer, { serviceId: others[1].fixed.id, startUnit: 24 }).expect(409);
  assert.equal(sixth.body.error.code, 'TOO_MANY_PENDING');
});

test('a booking can be moved three times, not more', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, date: TUESDAY, startUnit: 20 }).expect(201);
  for (const startUnit of [22, 24, 26]) {
    await customer.post(`/api/v1/bookings/${b.id}/reschedule`).send({ date: TUESDAY, startUnit }).expect(200);
  }
  const res = await customer.post(`/api/v1/bookings/${b.id}/reschedule`).send({ date: TUESDAY, startUnit: 28 }).expect(409);
  assert.equal(res.body.error.code, 'RESCHEDULE_LIMIT');
});

test('a provider who never turns up is marked as a no-show and the customer is told', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  clock.advanceMinutes(5 * 60); // 13:00: job ended 11:30, grace is 2 hours
  assert.equal(await markNoShows(clock.t), 0, 'not before the grace period is over');
  clock.advanceMinutes(60);
  assert.equal(await markNoShows(clock.t), 1);

  const after = (await customer.get(`/api/v1/bookings/${b.id}`).expect(200)).body;
  assert.deepEqual([after.status, after.cancel.by], ['CANCELLED', 'system']);
  assert.equal((await Provider.findById(provider.provider._id)).stats.noShows, 1);
  await settled();
  const inbox = (await customer.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.equal(inbox[0].title, 'Provider did not arrive');
  await assertSlotInvariants();
});

test('cancelling after the start time is late for the provider, not for a waiting customer', async () => {
  const { body: a } = await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${a.id}/accept`).expect(200);
  const { body: b } = await book(customer, { serviceId: provider.fixed.id, startUnit: 25 }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  clock.t = new Date('2026-11-02T07:30:00Z'); // 13:00 India time: both start times have passed

  const byCustomer = await customer.post(`/api/v1/bookings/${a.id}/cancel`).send({ reason: 'Nobody came' }).expect(200);
  assert.equal(byCustomer.body.cancel.late, false);
  const byProvider = await provider.agent.post(`/api/v1/bookings/${b.id}/cancel`).send({ reason: 'Running behind' }).expect(200);
  assert.equal(byProvider.body.cancel.late, true);
});

test('locations outside India are refused everywhere', async () => {
  const nullIsland = await book(customer, { serviceId: provider.fixed.id, location: { lat: 0, lng: 0 } }).expect(400);
  assert.equal(nullIsland.body.error.code, 'VALIDATION_ERROR');
  // Swapped latitude and longitude for Pune
  await request(app).get('/api/v1/providers/search').query({ category: 'electrician', lat: PUNE.lng, lng: PUNE.lat }).expect(400);
  await provider.agent.patch('/api/v1/providers/me').send({ location: { lat: 51.5, lng: -0.12 } }).expect(400);
});

test('a suspended provider cannot be booked even through an old link', async () => {
  const { agent: admin } = await import('./helpers/factory.js').then((f) => f.loginAsNewAdmin(app));
  await admin.post(`/api/v1/admin/users/${provider.user.id}/suspend`).send({ reason: 'Under review' }).expect(200);
  const res = await book(customer, { serviceId: provider.fixed.id, date: MONDAY }).expect(404);
  assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
});

test('booking lists come in pages (EC-31)', async () => {
  const other = await setupProvider(app);
  await book(customer, { serviceId: provider.fixed.id, startUnit: 20 }).expect(201);
  await book(customer, { serviceId: provider.fixed.id, startUnit: 24 }).expect(201);
  await book(customer, { serviceId: other.fixed.id, startUnit: 20 }).expect(201);
  const first = (await customer.get('/api/v1/bookings').query({ limit: 2 }).expect(200)).body;
  assert.deepEqual([first.bookings.length, first.page, first.hasMore], [2, 1, true]);
  const second = (await customer.get('/api/v1/bookings').query({ limit: 2, page: 2 }).expect(200)).body;
  assert.deepEqual([second.bookings.length, second.hasMore], [1, false]);
  const ids = new Set([...first.bookings, ...second.bookings].map((b) => b.id));
  assert.equal(ids.size, 3, 'no booking appears twice');
});

test('a double click on Accept runs once (EC-26)', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}/accept`;
  const results = await Promise.all([provider.agent.post(url), provider.agent.post(url)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await Provider.findById(provider.provider._id)).stats.accepted, 1);
  await assertSlotInvariants();
});
