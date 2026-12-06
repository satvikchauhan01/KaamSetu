import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';

const app = createApp();
before(startDb);
after(stopDb);
beforeEach(clearDb);

test('new providers get Monday to Saturday, 09:00 to 18:00', async () => {
  const { agent } = await registerAs(app, 'provider');
  const res = await agent.get('/api/v1/availability/me').expect(200);
  assert.equal(res.body.weekly.length, 6);
  assert.deepEqual(res.body.weekly[0], { day: 1, startUnit: 18, endUnit: 36 });
  assert.equal(res.body.travelBufferUnits, 0);
});

test('provider replaces weekly hours, including split shifts', async () => {
  const { agent } = await registerAs(app, 'provider');
  const weekly = [
    { day: 2, startUnit: 28, endUnit: 40 },
    { day: 1, startUnit: 18, endUnit: 24 },
    { day: 1, startUnit: 28, endUnit: 36 },
  ];
  const res = await agent.put('/api/v1/availability/me').send({ weekly, travelBufferUnits: 1 }).expect(200);
  assert.deepEqual(res.body.weekly.map((w) => [w.day, w.startUnit]), [[1, 18], [1, 28], [2, 28]]);
  assert.equal(res.body.travelBufferUnits, 1);
});

test('overlapping or backwards windows are rejected', async () => {
  const { agent } = await registerAs(app, 'provider');
  await agent.put('/api/v1/availability/me')
    .send({ weekly: [{ day: 1, startUnit: 18, endUnit: 30 }, { day: 1, startUnit: 28, endUnit: 36 }] })
    .expect(400);
  await agent.put('/api/v1/availability/me').send({ weekly: [{ day: 1, startUnit: 30, endUnit: 30 }] }).expect(400);
  await agent.put('/api/v1/availability/me').send({ weekly: [], travelBufferUnits: 3 }).expect(400);
});

test('only providers can read or change availability', async () => {
  await request(app).get('/api/v1/availability/me').expect(401);
  const { agent } = await registerAs(app, 'customer');
  await agent.get('/api/v1/availability/me').expect(403);
});
