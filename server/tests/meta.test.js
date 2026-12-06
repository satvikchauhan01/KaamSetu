// Platform behaviour: /meta, request ids, the origin check, and how database
// trouble is reported (docs/EDGE_CASES.md EC-08, EC-21, EC-29, EC-32, EC-33).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { startDb, stopDb } from './helpers/db.js';
import { appWithClock, MONDAY_8AM } from './helpers/booking.js';
import { errorHandler } from '../src/middleware/error.js';

const { app } = appWithClock();
before(startDb);
after(stopDb);

test('meta gives the server clock, categories and limits', async () => {
  const res = await request(app).get('/api/v1/meta').expect(200);
  assert.equal(res.body.serverTime, MONDAY_8AM.toISOString());
  assert.equal(res.body.timeZone, 'Asia/Kolkata');
  assert.ok(res.body.categories.includes('electrician'));
  assert.equal(res.body.limits.holdMinutes, 15);
  assert.equal(res.body.paymentProvider, 'mock');
});

test('every response carries a request id; a sane incoming id is kept', async () => {
  const fresh = await request(app).get('/api/v1/meta').expect(200);
  assert.match(fresh.headers['x-request-id'], /^[0-9a-f-]{36}$/);
  const kept = await request(app).get('/api/v1/meta').set('X-Request-Id', 'edge-proxy-1234').expect(200);
  assert.equal(kept.headers['x-request-id'], 'edge-proxy-1234');
  const junk = await request(app).get('/api/v1/meta').set('X-Request-Id', '<script>').expect(200);
  assert.notEqual(junk.headers['x-request-id'], '<script>');
});

test('writes from another website are refused; the app itself and scripts pass', async () => {
  const body = { phone: '9000000999', password: 'whatever1' };
  const evil = await request(app).post('/api/v1/auth/login').set('Origin', 'https://evil.example').send(body).expect(403);
  assert.equal(evil.body.error.code, 'BAD_ORIGIN');
  await request(app).post('/api/v1/auth/login').set('Origin', 'http://localhost:5173').send(body).expect(401);
  await request(app).post('/api/v1/auth/login').send(body).expect(401);
  await request(app).get('/api/v1/meta').set('Origin', 'https://evil.example').expect(200); // reads are not writes
});

function run(err) {
  const res = { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  errorHandler(err, { method: 'GET', path: '/x', id: 'req-1' }, res, () => {});
  return res;
}

test('database outages and overload become 503s with a request id, not 500s', () => {
  const down = new Error('connect ECONNREFUSED');
  down.name = 'MongoServerSelectionError';
  const a = run(down);
  assert.equal(a.statusCode, 503);
  assert.equal(a.body.error.code, 'SERVICE_UNAVAILABLE');
  assert.equal(a.body.error.requestId, 'req-1');

  const busy = new Error('Write conflict');
  busy.code = 112;
  assert.equal(run(busy).body.error.code, 'SERVICE_BUSY');
  assert.equal(run(new Error('Operation `x.find()` buffering timed out after 10000ms')).statusCode, 503);

  const bug = run(new TypeError('x is undefined'));
  assert.equal(bug.statusCode, 500);
  assert.equal(bug.body.error.requestId, 'req-1');
});

test('health turns 503 while the database is disconnected', async () => {
  await mongoose.disconnect();
  const res = await request(app).get('/api/v1/health').expect(503);
  assert.equal(res.body.db, false);
});
