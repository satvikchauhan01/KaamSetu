import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Provider } from '../src/modules/providers/provider.model.js';
import { Availability } from '../src/modules/availability/availability.model.js';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { nextPhone, PASSWORD, registerAs } from './helpers/factory.js';

const app = createApp();
before(startDb);
after(stopDb);
beforeEach(clearDb);

test('register a customer sets an httpOnly cookie and hides the password hash', async () => {
  const res = await request(app).post('/api/v1/auth/register')
    .send({ name: 'Asha', phone: nextPhone(), password: PASSWORD, role: 'customer' })
    .expect(201);
  assert.equal(res.body.user.role, 'customer');
  assert.equal(res.body.user.passwordHash, undefined);
  const cookie = res.headers['set-cookie'].join(';');
  assert.match(cookie, /ks_token=/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
});

test('register a provider also creates the profile and default working hours', async () => {
  const { agent, user } = await registerAs(app, 'provider');
  const provider = await Provider.findOne({ userId: user.id });
  assert.ok(provider);
  assert.equal(provider.verification.status, 'UNSUBMITTED');
  const availability = await Availability.findOne({ providerId: provider._id });
  assert.equal(availability.weekly.length, 6);
  const me = await agent.get('/api/v1/auth/me').expect(200);
  assert.equal(me.body.providerId, String(provider._id));
});

test('duplicate phone number is rejected with 409', async () => {
  const { phone } = await registerAs(app, 'customer');
  const res = await request(app).post('/api/v1/auth/register')
    .send({ name: 'Other', phone, password: PASSWORD, role: 'customer' }).expect(409);
  assert.equal(res.body.error.code, 'PHONE_TAKEN');
});

test('register validates phone, password and role', async () => {
  const bad = [
    { name: 'A B', phone: '12345', password: PASSWORD, role: 'customer' },
    { name: 'A B', phone: nextPhone(), password: 'short', role: 'customer' },
    { name: 'A B', phone: nextPhone(), password: PASSWORD, role: 'admin' },
    { name: 'A B', phone: nextPhone(), password: PASSWORD, role: 'customer', extra: 1 },
  ];
  for (const body of bad) {
    const res = await request(app).post('/api/v1/auth/register').send(body).expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  }
});

test('login works and wrong password or unknown phone give the same 401', async () => {
  const { phone } = await registerAs(app, 'customer');
  await request(app).post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);
  const wrong = await request(app).post('/api/v1/auth/login').send({ phone, password: 'wrongpass1' }).expect(401);
  const unknown = await request(app).post('/api/v1/auth/login').send({ phone: nextPhone(), password: PASSWORD }).expect(401);
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');
  assert.equal(wrong.body.error.message, unknown.body.error.message);
});

test('me needs a valid session; logout ends it', async () => {
  await request(app).get('/api/v1/auth/me').expect(401);
  await request(app).get('/api/v1/auth/me').set('Cookie', 'ks_token=not-a-real-token').expect(401);
  const { agent } = await registerAs(app, 'customer');
  const me = await agent.get('/api/v1/auth/me').expect(200);
  assert.equal(me.body.user.role, 'customer');
  await agent.post('/api/v1/auth/logout').expect(204);
  await agent.get('/api/v1/auth/me').expect(401);
});
