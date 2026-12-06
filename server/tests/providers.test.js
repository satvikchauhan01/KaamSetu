import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { makeReadyProvider, registerAs, setOfferingActive } from './helpers/factory.js';

const app = createApp();
before(startDb);
after(stopDb);
beforeEach(clearDb);

const PUNE = { lat: 18.5204, lng: 73.8567 };

test('provider updates profile and location', async () => {
  const { agent } = await registerAs(app, 'provider');
  const res = await agent.patch('/api/v1/providers/me')
    .send({ categories: ['plumber'], location: PUNE, area: 'Kothrud', serviceRadiusKm: 8, experienceYears: 4 })
    .expect(200);
  assert.deepEqual(res.body.location, PUNE);
  assert.deepEqual(res.body.categories, ['plumber']);
  assert.equal(res.body.serviceRadiusKm, 8);
});

test('profile routes reject customers, guests and bad input', async () => {
  const { agent: customer } = await registerAs(app, 'customer');
  await customer.patch('/api/v1/providers/me').send({ bio: 'hi' }).expect(403);
  await request(app).get('/api/v1/providers/me').expect(401);
  const { agent } = await registerAs(app, 'provider');
  const res = await agent.patch('/api/v1/providers/me').send({ categories: ['astrologer'] }).expect(400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  await agent.patch('/api/v1/providers/me').send({}).expect(400);
});

test('services follow the pricing rules', async () => {
  const { agent } = await registerAs(app, 'provider');
  await agent.patch('/api/v1/providers/me').send({ categories: ['electrician'] }).expect(200);
  const base = { category: 'electrician', title: 'Wiring check', durationMinutes: 60 };

  const fixed = await agent.post('/api/v1/providers/me/services')
    .send({ ...base, pricingModel: 'FIXED', pricePaise: 49900 }).expect(201);
  assert.equal(fixed.body.pricePaise, 49900);

  await agent.post('/api/v1/providers/me/services')
    .send({ ...base, pricingModel: 'INSPECTION', pricePaise: 100, visitChargePaise: 14900 }).expect(400);
  await agent.post('/api/v1/providers/me/services')
    .send({ ...base, pricingModel: 'HOURLY' }).expect(400);
  const notInProfile = await agent.post('/api/v1/providers/me/services')
    .send({ ...base, category: 'plumber', pricingModel: 'FIXED', pricePaise: 100 }).expect(400);
  assert.equal(notInProfile.body.error.code, 'CATEGORY_NOT_IN_PROFILE');

  // Switching to INSPECTION without clearing the price leaves it inconsistent.
  await agent.patch(`/api/v1/providers/me/services/${fixed.body.id}`).send({ pricingModel: 'INSPECTION' }).expect(400);
  await agent.patch(`/api/v1/providers/me/services/${fixed.body.id}`)
    .send({ pricingModel: 'INSPECTION', pricePaise: 0, visitChargePaise: 14900 }).expect(200);

  const removed = await agent.delete(`/api/v1/providers/me/services/${fixed.body.id}`).expect(200);
  assert.equal(removed.body.active, false);
});

test('a category with active services cannot be removed', async () => {
  const { agent } = await makeReadyProvider(app, { verified: false });
  const res = await agent.patch('/api/v1/providers/me').send({ categories: ['plumber'] }).expect(409);
  assert.equal(res.body.error.code, 'CATEGORY_IN_USE');
});

test('public profile is shown only for verified providers and never includes the phone', async () => {
  const { provider: unverified } = await makeReadyProvider(app, { verified: false });
  await request(app).get(`/api/v1/providers/${unverified._id}`).expect(404);

  const { provider } = await makeReadyProvider(app);
  const res = await request(app).get(`/api/v1/providers/${provider._id}`).expect(200);
  assert.equal(res.body.documentsChecked, true);
  assert.equal(res.body.phone, undefined);
  assert.equal(res.body.services.length, 1);
  await request(app).get('/api/v1/providers/not-an-id').expect(400);
});

test('search returns verified providers inside their own radius, nearest first', async () => {
  // About 1.1 km and 3.3 km north of the customer.
  const near = await makeReadyProvider(app, { lat: PUNE.lat + 0.01, lng: PUNE.lng });
  const far = await makeReadyProvider(app, { lat: PUNE.lat + 0.03, lng: PUNE.lng });
  // 3.3 km away but only travels 2 km: must be filtered out.
  await makeReadyProvider(app, { lat: PUNE.lat - 0.03, lng: PUNE.lng, radiusKm: 2 });
  // Unverified, and verified-but-service-off: both filtered out.
  await makeReadyProvider(app, { lat: PUNE.lat, lng: PUNE.lng + 0.005, verified: false });
  const inactive = await makeReadyProvider(app, { lat: PUNE.lat, lng: PUNE.lng - 0.005 });
  await setOfferingActive(inactive.offering.id, false);

  const res = await request(app).get('/api/v1/providers/search')
    .query({ category: 'electrician', ...PUNE }).expect(200);
  assert.deepEqual(res.body.results.map((r) => r.id), [String(near.provider._id), String(far.provider._id)]);
  assert.ok(Math.abs(res.body.results[0].distanceKm - 1.1) < 0.2);
  assert.equal(res.body.results[0].startingPricePaise, 29900);
  assert.equal(res.body.results[0].phone, undefined);

  const other = await request(app).get('/api/v1/providers/search').query({ category: 'plumber', ...PUNE }).expect(200);
  assert.equal(other.body.results.length, 0);
});

test('search validates its query', async () => {
  const res = await request(app).get('/api/v1/providers/search').query({ category: 'electrician' }).expect(400);
  assert.equal(res.body.error.details.part, 'query');
});
