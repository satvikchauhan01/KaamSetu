import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, setupProvider } from './helpers/booking.js';
import { attachRealtime } from '../src/modules/realtime/realtime.js';
import { settled } from '../src/utils/events.js';

const { app, clock } = appWithClock();
let server;
let realtime;
let url;
let sockets = [];

before(async () => {
  await startDb();
  server = http.createServer(app);
  realtime = attachRealtime(server);
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});
after(async () => {
  await realtime.close();
  server.close();
  await stopDb();
});
beforeEach(async () => {
  await settled();
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
});
afterEach(() => {
  sockets.forEach((s) => s.close());
  sockets = [];
});

function open(cookie) {
  const s = connect(url, { transports: ['websocket'], extraHeaders: cookie ? { cookie } : {}, reconnection: false });
  sockets.push(s);
  return s;
}
const connected = (s) => new Promise((resolve, reject) => {
  s.on('connect', resolve);
  s.on('connect_error', reject);
});
const next = (s, event, ms = 3000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`no "${event}" within ${ms} ms`)), ms);
  s.once(event, (data) => { clearTimeout(t); resolve(data); });
});
const join = (s, bookingId) => s.emitWithAck('booking:join', bookingId);

test('sockets need a valid session cookie', async () => {
  await assert.rejects(connected(open()), /UNAUTHORIZED/);
  await assert.rejects(connected(open('ks_token=forged')), /UNAUTHORIZED/);
  const { cookie } = await registerAs(app, 'customer');
  await connected(open(cookie));
});

test('only the parties can join a booking room', async () => {
  const provider = await setupProvider(app);
  const customer = await registerAs(app, 'customer');
  const stranger = await registerAs(app, 'customer');
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);

  const mine = open(customer.cookie);
  await connected(mine);
  assert.deepEqual(await join(mine, b.id), { ok: true });
  const theirs = open(stranger.cookie);
  await connected(theirs);
  assert.deepEqual(await join(theirs, b.id), { ok: false, error: 'NOT_FOUND' });
  assert.deepEqual(await join(theirs, 'nope'), { ok: false, error: 'INVALID_ID' });
});

test('booking changes reach both sides live', async () => {
  const provider = await setupProvider(app);
  const customer = await registerAs(app, 'customer');
  const providerSocket = open(provider.cookie);
  await connected(providerSocket);

  // A new request appears on the provider's dashboard without a refresh.
  const created = next(providerSocket, 'booking:updated');
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);
  assert.deepEqual(await created, { id: b.id, status: 'PENDING', action: 'create' });

  const customerSocket = open(customer.cookie);
  await connected(customerSocket);
  await join(customerSocket, b.id);
  const accepted = next(customerSocket, 'booking:updated');
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  assert.deepEqual(await accepted, { id: b.id, status: 'ACCEPTED', action: 'accept' });
});

test('chat messages and notifications are pushed live, and only to the right people', async () => {
  const provider = await setupProvider(app);
  const customer = await registerAs(app, 'customer');
  const stranger = await registerAs(app, 'customer');
  const { body: b } = await book(customer.agent, { serviceId: provider.fixed.id }).expect(201);
  await settled();

  const providerSocket = open(provider.cookie);
  const strangerSocket = open(stranger.cookie);
  await Promise.all([connected(providerSocket), connected(strangerSocket)]);
  await join(providerSocket, b.id);
  let strangerHeard = false;
  strangerSocket.on('chat:message', () => { strangerHeard = true; });
  strangerSocket.on('notification', () => { strangerHeard = true; });

  const message = next(providerSocket, 'chat:message');
  const notice = next(providerSocket, 'notification');
  await customer.agent.post(`/api/v1/bookings/${b.id}/messages`).send({ text: 'Running late?' }).expect(201);
  assert.equal((await message).text, 'Running late?');
  assert.match((await notice).title, /New message from/);
  await settled();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(strangerHeard, false);
});

test('logging out everywhere cuts live connections too (EC-03)', async () => {
  const { agent, cookie } = await registerAs(app, 'customer');
  const s = open(cookie);
  await connected(s);
  const gone = new Promise((resolve) => s.on('disconnect', resolve));
  await agent.post('/api/v1/auth/logout-all').expect(204);
  assert.equal(await gone, 'io server disconnect');
  await assert.rejects(connected(open(cookie)), /UNAUTHORIZED/, 'the old cookie cannot reconnect');
});
