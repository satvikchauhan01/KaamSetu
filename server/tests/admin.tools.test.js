// Admin tools for production: suspensions, revocation, stuck jobs, review
// moderation (docs/EDGE_CASES.md EC-07, EC-12, EC-17, EC-18, EC-25).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { PASSWORD, loginAsNewAdmin, registerAs } from './helpers/factory.js';
import { MONDAY_8AM, PUNE, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { AuditLog } from '../src/modules/admin/audit.model.js';
import { Provider } from '../src/modules/providers/provider.model.js';
import { SlotLock } from '../src/modules/bookings/slotLock.model.js';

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

const search = () => request(app).get('/api/v1/providers/search').query({ category: 'electrician', ...PUNE });

test('admins can find users by name or phone and filter by role', async () => {
  const res = await admin.get('/api/v1/admin/users').query({ role: 'provider' }).expect(200);
  assert.equal(res.body.users.length, 1);
  const byPhone = await admin.get('/api/v1/admin/users').query({ q: customer.phone.slice(0, 5) }).expect(200);
  assert.ok(byPhone.body.users.some((u) => u.phone === customer.phone));
  await customer.agent.get('/api/v1/admin/users').expect(403);
});

test('suspending a provider ends sessions, hides them and cancels open bookings', async () => {
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);

  const res = await admin.post(`/api/v1/admin/users/${provider.user.id}/suspend`).send({ reason: 'Fake documents found' }).expect(200);
  assert.equal(res.body.cancelledBookings, 1);
  await provider.agent.get('/api/v1/auth/me').expect(401);
  await request(app).post('/api/v1/auth/login').send({ phone: provider.user.phone, password: PASSWORD }).expect(401);
  assert.equal((await search().expect(200)).body.results.length, 0);
  await request(app).get(`/api/v1/providers/${provider.provider._id}`).expect(404);

  const booking = (await customer.agent.get(`/api/v1/bookings/${b.id}`).expect(200)).body;
  assert.deepEqual([booking.status, booking.cancel.by], ['CANCELLED', 'system']);
  assert.equal(await SlotLock.countDocuments({ bookingId: b.id }), 0);
  await settled();
  const inbox = (await customer.agent.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.equal(inbox[0].title, 'Booking cancelled');

  assert.equal((await admin.post(`/api/v1/admin/users/${provider.user.id}/suspend`).send({ reason: 'Again please' }).expect(409)).body.error.code, 'ALREADY_SUSPENDED');
  await admin.post(`/api/v1/admin/users/${provider.user.id}/reactivate`).send({}).expect(200);
  await request(app).post('/api/v1/auth/login').send({ phone: provider.user.phone, password: PASSWORD }).expect(200);
  assert.equal((await search().expect(200)).body.results.length, 1);
  assert.deepEqual((await AuditLog.find().sort({ createdAt: 1 })).map((l) => l.action), ['user.suspend', 'user.reactivate']);
});

test('admins cannot be suspended from the admin tools', async () => {
  const other = await loginAsNewAdmin(app);
  const me = (await other.agent.get('/api/v1/auth/me').expect(200)).body.user;
  const res = await admin.post(`/api/v1/admin/users/${me.id}/suspend`).send({ reason: 'Testing this' }).expect(403);
  assert.equal(res.body.error.code, 'CANNOT_SUSPEND_ADMIN');
});

test('revoking a verified provider cancels their open bookings', async () => {
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);
  await admin.post(`/api/v1/admin/providers/${provider.provider._id}/reject`).send({ note: 'Licence expired' }).expect(200);
  const booking = (await customer.agent.get(`/api/v1/bookings/${b.id}`).expect(200)).body;
  assert.equal(booking.status, 'CANCELLED');
  assert.match(booking.cancel.reason, /no longer verified/);
});

test('stuck jobs show up for admins, who can complete or cancel them', async () => {
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  await provider.agent.post(`${url}/start`).send({ otp: (await customer.agent.get(`${url}/otp`)).body.otp }).expect(200);

  assert.equal((await admin.get('/api/v1/admin/bookings').query({ view: 'attention' }).expect(200)).body.bookings.length, 0);
  clock.advanceMinutes(16 * 60); // 11:30 end + 12 h has passed
  const stuck = (await admin.get('/api/v1/admin/bookings').query({ view: 'attention' }).expect(200)).body.bookings;
  assert.equal(stuck.length, 1);
  assert.match(stuck[0].attention, /Still in progress/);

  await admin.post(`/api/v1/admin/bookings/${b.id}/complete`).send({ reason: 'Customer confirmed by phone' }).expect(200);
  await settled();
  const payment = (await customer.agent.get(`/api/v1/payments/${b.id}`).expect(200)).body;
  assert.deepEqual([payment.status, payment.amountPaise], ['UNPAID', 29900]);
  assert.equal(await AuditLog.countDocuments({ action: 'booking.adminComplete' }), 1);

  const { body: other } = await book(customer.agent, { serviceId: provider.fixed.id, date: '2026-11-03' }).expect(201);
  const cancelled = await admin.post(`/api/v1/admin/bookings/${other.id}/cancel`).send({ reason: 'Duplicate request' }).expect(200);
  assert.equal(cancelled.body.cancel.by, 'admin');
  assert.equal(await SlotLock.countDocuments({ bookingId: other.id }), 0);
  await admin.post(`/api/v1/admin/bookings/${b.id}/cancel`).send({ reason: 'Already done' }).expect(409);
});

test('hiding a review takes it out of the rating and the public list, exactly once', async () => {
  const id = await completeBooking(customer.agent, provider.agent, provider.fixed.id);
  const { body: review } = await customer.agent.post('/api/v1/reviews').send({ bookingId: id, rating: 1, comment: 'Call me at ...' }).expect(201);
  const list = (await admin.get('/api/v1/admin/reviews').expect(200)).body.reviews;
  assert.equal(list[0].provider, provider.user.name);

  await admin.post(`/api/v1/admin/reviews/${review.id}/hide`).send({ reason: 'Contains personal details' }).expect(200);
  let p = await Provider.findById(provider.provider._id);
  assert.deepEqual([p.ratingSum, p.ratingCount], [0, 0]);
  assert.equal((await request(app).get(`/api/v1/reviews/provider/${provider.provider._id}`).expect(200)).body.reviews.length, 0);
  assert.equal((await admin.post(`/api/v1/admin/reviews/${review.id}/hide`).send({ reason: 'Double click here' }).expect(409)).body.error.code, 'ALREADY_HIDDEN');
  p = await Provider.findById(provider.provider._id);
  assert.equal(p.ratingCount, 0, 'a second hide does not subtract again');

  await admin.post(`/api/v1/admin/reviews/${review.id}/unhide`).send({ reason: 'Customer edited it' }).expect(200);
  p = await Provider.findById(provider.provider._id);
  assert.deepEqual([p.ratingSum, p.ratingCount], [1, 1]);
});
