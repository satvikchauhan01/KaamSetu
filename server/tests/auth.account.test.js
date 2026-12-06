// Account edge cases: phone formats, lockout, sessions, password change and
// reset, profile edits and deletion (docs/EDGE_CASES.md EC-01 to EC-06).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { PASSWORD, registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { clearMockOutbox, mockOutbox } from '../src/modules/notifications/email.adapter.js';
import { User } from '../src/modules/auth/user.model.js';
import { Provider } from '../src/modules/providers/provider.model.js';

const { app, clock } = appWithClock();
before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clearMockOutbox();
  clock.t = new Date(MONDAY_8AM);
});

const login = (phone, password = PASSWORD) => request(app).post('/api/v1/auth/login').send({ phone, password });

test('phone numbers are accepted in the usual Indian formats', async () => {
  const res = await request(app).post('/api/v1/auth/register')
    .send({ name: 'Format Test', phone: '+91 98765-43210', password: PASSWORD, role: 'customer' }).expect(201);
  assert.equal(res.body.user.phone, '9876543210');
  await login('098765 43210').expect(200);
  await login('919876543210').expect(200);
  const dup = await request(app).post('/api/v1/auth/register')
    .send({ name: 'Dup', phone: '9876543210', password: PASSWORD, role: 'customer' }).expect(409);
  assert.equal(dup.body.error.code, 'PHONE_TAKEN');
});

test('eight wrong passwords lock the account for 15 minutes', async () => {
  const { phone } = await registerAs(app, 'customer');
  for (let i = 0; i < 8; i++) await login(phone, 'wrong-pass').expect(401);
  const locked = await login(phone).expect(429);
  assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');
  clock.advanceMinutes(16);
  await login(phone).expect(200);
  assert.equal((await User.findOne({ phone })).login.failed, 0);
});

test('changing the password ends other sessions but keeps this one', async () => {
  const { agent, phone } = await registerAs(app, 'customer');
  const other = request.agent(app);
  await other.post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);

  assert.equal((await agent.post('/api/v1/auth/change-password').send({ currentPassword: 'nope-nope', newPassword: 'brand-new-1' }).expect(400)).body.error.code, 'WRONG_PASSWORD');
  await agent.post('/api/v1/auth/change-password').send({ currentPassword: PASSWORD, newPassword: PASSWORD }).expect(400);
  await agent.post('/api/v1/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'brand-new-1' }).expect(200);

  await agent.get('/api/v1/auth/me').expect(200);
  await other.get('/api/v1/auth/me').expect(401);
  await login(phone, 'brand-new-1').expect(200);
  await login(phone).expect(401);
});

test('log out everywhere ends every session', async () => {
  const { agent, phone } = await registerAs(app, 'customer');
  const other = request.agent(app);
  await other.post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);
  await agent.post('/api/v1/auth/logout-all').expect(204);
  await agent.get('/api/v1/auth/me').expect(401);
  await other.get('/api/v1/auth/me').expect(401);
});

test('password reset by e-mail: single use, expires, and never reveals who is registered', async () => {
  const { phone } = await registerAs(app, 'customer', { email: 'reset.me@example.com' });
  const { phone: noEmail } = await registerAs(app, 'customer');
  const a = await request(app).post('/api/v1/auth/forgot-password').send({ phone }).expect(200);
  const b = await request(app).post('/api/v1/auth/forgot-password').send({ phone: noEmail }).expect(200);
  const c = await request(app).post('/api/v1/auth/forgot-password').send({ phone: '9999999999' }).expect(200);
  assert.equal(a.body.message, b.body.message);
  assert.equal(a.body.message, c.body.message);
  assert.equal(mockOutbox().length, 1, 'only the account with an e-mail gets a link');

  const token = mockOutbox()[0].text.match(/token=([a-f0-9]{64})/)[1];
  await request(app).post('/api/v1/auth/reset-password').send({ token, newPassword: 'reset-done-1' }).expect(200);
  await login(phone, 'reset-done-1').expect(200);
  const reused = await request(app).post('/api/v1/auth/reset-password').send({ token, newPassword: 'again-again-1' }).expect(400);
  assert.equal(reused.body.error.code, 'RESET_TOKEN_INVALID');

  clearMockOutbox();
  await request(app).post('/api/v1/auth/forgot-password').send({ phone }).expect(200);
  const late = mockOutbox()[0].text.match(/token=([a-f0-9]{64})/)[1];
  clock.advanceMinutes(31);
  await request(app).post('/api/v1/auth/reset-password').send({ token: late, newPassword: 'too-late-11' }).expect(400);
});

test('profile edits check e-mail uniqueness', async () => {
  await registerAs(app, 'customer', { email: 'taken@example.com' });
  const { agent } = await registerAs(app, 'customer');
  const res = await agent.patch('/api/v1/auth/me').send({ name: 'New Name', language: 'hi' }).expect(200);
  assert.deepEqual([res.body.user.name, res.body.user.language], ['New Name', 'hi']);
  assert.equal((await agent.patch('/api/v1/auth/me').send({ email: 'TAKEN@example.com' }).expect(409)).body.error.code, 'EMAIL_TAKEN');
  await agent.patch('/api/v1/auth/me').send({}).expect(400);
});

test('deleting an account needs no open work, then anonymises it and frees the phone', async () => {
  const provider = await setupProvider(app);
  const { agent, phone } = await registerAs(app, 'customer');
  const { body: b } = await book(agent, { serviceId: provider.fixed.id }).expect(201);

  await agent.delete('/api/v1/auth/me').send({ password: 'wrong-pass' }).expect(400);
  assert.equal((await agent.delete('/api/v1/auth/me').send({ password: PASSWORD }).expect(409)).body.error.code, 'ACCOUNT_HAS_OPEN_WORK');
  await agent.post(`/api/v1/bookings/${b.id}/cancel`).send({ reason: 'Leaving the app' }).expect(200);
  await agent.delete('/api/v1/auth/me').send({ password: PASSWORD }).expect(204);

  await agent.get('/api/v1/auth/me').expect(401);
  await login(phone).expect(401);
  const gone = await User.findOne({ name: 'Deleted user' });
  assert.ok(gone.deletedAt);
  assert.equal(gone.email, undefined);
  await request(app).post('/api/v1/auth/register').send({ name: 'Someone New', phone, password: PASSWORD, role: 'customer' }).expect(201);
  const asProvider = await provider.agent.get(`/api/v1/bookings/${b.id}`).expect(200);
  assert.equal(asProvider.body.customer.name, 'Deleted user');
});

test('a deleted provider disappears from search', async () => {
  const provider = await setupProvider(app);
  await provider.agent.delete('/api/v1/auth/me').send({ password: PASSWORD }).expect(204);
  assert.equal((await Provider.findById(provider.provider._id)).active, false);
  const res = await request(app).get('/api/v1/providers/search').query({ category: 'electrician', lat: 18.5204, lng: 73.8567 }).expect(200);
  assert.equal(res.body.results.length, 0);
});
