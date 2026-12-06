import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { makeReadyProvider, registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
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
  customer = (await registerAs(app, 'customer', { name: 'Asha Kulkarni' })).agent;
});

test('a customer reviews a completed job once, and the rating sums update', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  const res = await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 4, comment: 'On time and neat' }).expect(201);
  assert.equal(res.body.rating, 4);
  const p = await Provider.findById(provider.provider._id);
  assert.deepEqual([p.ratingSum, p.ratingCount], [4, 1]);

  const again = await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 5 }).expect(409);
  assert.equal(again.body.error.code, 'ALREADY_REVIEWED');
  assert.equal((await Provider.findById(provider.provider._id)).ratingCount, 1, 'a refused review changes nothing');

  const mine = await provider.agent.get(`/api/v1/reviews/booking/${id}`).expect(200);
  assert.equal(mine.body.review.comment, 'On time and neat');
  await settled();
  const inbox = (await provider.agent.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.ok(inbox.some((n) => n.title === 'New review: 4 / 5'));
});

test('public reviews show a short name and the rating summary', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 5, comment: 'Great' }).expect(201);
  const { body } = await request(app).get(`/api/v1/reviews/provider/${provider.provider._id}`).expect(200);
  assert.equal(body.reviews[0].customer, 'Asha K.');
  assert.deepEqual(body.rating, { average: 5, count: 1 });
  const profile = await request(app).get(`/api/v1/providers/${provider.provider._id}`).expect(200);
  assert.deepEqual(profile.body.rating, { average: 5, count: 1 });
});

test('reviews follow the rules', async () => {
  const { body: pending } = await book(customer, { serviceId: provider.fixed.id, startUnit: 30 }).expect(201);
  assert.equal((await customer.post('/api/v1/reviews').send({ bookingId: pending.id, rating: 5 }).expect(409)).body.error.code, 'NOT_COMPLETED');
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 6 }).expect(400);
  await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 3.5 }).expect(400);
  await provider.agent.post('/api/v1/reviews').send({ bookingId: id, rating: 5 }).expect(403);
  const stranger = (await registerAs(app, 'customer')).agent;
  await stranger.post('/api/v1/reviews').send({ bookingId: id, rating: 1 }).expect(404);
  clock.advanceMinutes(31 * 24 * 60);
  assert.equal((await customer.post('/api/v1/reviews').send({ bookingId: id, rating: 5 }).expect(409)).body.error.code, 'REVIEW_WINDOW_CLOSED');
});

test('reviews of unverified providers are not public', async () => {
  const hidden = await makeReadyProvider(app, { verified: false });
  await request(app).get(`/api/v1/reviews/provider/${hidden.provider._id}`).expect(404);
});
