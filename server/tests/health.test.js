import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { startDb, stopDb } from './helpers/db.js';

const app = createApp();

before(startDb);
after(stopDb);

test('health reports the database connection', async () => {
  const res = await request(app).get('/api/v1/health').expect(200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.db, true);
  assert.equal(typeof res.body.uptimeSeconds, 'number');
});

test('test database is a replica set, so transactions work', async () => {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName, 'expected a replica set name');
  const session = await mongoose.startSession();
  await session.withTransaction(async () => {
    await mongoose.connection.db.collection('tx_probe').insertOne({ ok: 1 }, { session });
  });
  await session.endSession();
});

test('unknown routes return the standard error shape', async () => {
  const res = await request(app).get('/api/v1/nope').expect(404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('invalid JSON returns 400 BAD_JSON', async () => {
  const res = await request(app)
    .post('/api/v1/health')
    .set('Content-Type', 'application/json')
    .send('{bad json');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'BAD_JSON');
});
