import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';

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

const chatUrl = (id) => `/api/v1/bookings/${id}/messages`;

test('customer and provider talk inside the booking', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const first = await customer.post(chatUrl(b.id)).send({ text: '  Please bring a ladder  ' }).expect(201);
  assert.equal(first.body.text, 'Please bring a ladder');
  assert.equal(first.body.senderRole, 'customer');
  await provider.agent.post(chatUrl(b.id)).send({ text: 'Sure, see you at 10:30' }).expect(201);

  const history = await provider.agent.get(chatUrl(b.id)).expect(200);
  assert.deepEqual(history.body.messages.map((m) => m.senderRole), ['customer', 'provider']);
  assert.equal(history.body.open, true);
  assert.equal(history.body.hasMore, false);
});

test('outsiders cannot read or write; admins can read but not write', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await customer.post(chatUrl(b.id)).send({ text: 'Hello' }).expect(201);
  const stranger = (await registerAs(app, 'customer')).agent;
  await stranger.get(chatUrl(b.id)).expect(404);
  await stranger.post(chatUrl(b.id)).send({ text: 'hi' }).expect(404);
  const { agent: admin } = await loginAsNewAdmin(app);
  assert.equal((await admin.get(chatUrl(b.id)).expect(200)).body.messages.length, 1);
  await admin.post(chatUrl(b.id)).send({ text: 'admin here' }).expect(403);
});

test('messages are validated', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await customer.post(chatUrl(b.id)).send({ text: '   ' }).expect(400);
  await customer.post(chatUrl(b.id)).send({ text: 'x'.repeat(1001) }).expect(400);
  await customer.post(chatUrl(b.id)).send({ text: 'ok', extra: true }).expect(400);
  await customer.get('/api/v1/bookings/not-an-id/messages').expect(400);
});

test('chat closes for cancelled bookings but keeps its history', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await customer.post(chatUrl(b.id)).send({ text: 'Before cancelling' }).expect(201);
  await customer.post(`/api/v1/bookings/${b.id}/cancel`).send({ reason: 'Not needed' }).expect(200);
  const res = await provider.agent.post(chatUrl(b.id)).send({ text: 'Why?' }).expect(409);
  assert.equal(res.body.error.code, 'CHAT_CLOSED');
  const history = await customer.get(chatUrl(b.id)).expect(200);
  assert.equal(history.body.open, false);
  assert.equal(history.body.messages.length, 1);
});

test('chat stays open for 7 days after completion', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  clock.advanceMinutes(6 * 24 * 60);
  await customer.post(chatUrl(id)).send({ text: 'The fan is still fine, thanks' }).expect(201);
  clock.advanceMinutes(2 * 24 * 60);
  const res = await customer.post(chatUrl(id)).send({ text: 'One more thing' }).expect(409);
  assert.equal(res.body.error.code, 'CHAT_CLOSED');
});

test('older messages load page by page', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  for (let i = 1; i <= 5; i++) {
    await customer.post(chatUrl(b.id)).send({ text: `message ${i}` }).expect(201);
  }
  const latest = await customer.get(chatUrl(b.id)).query({ limit: 2 }).expect(200);
  assert.deepEqual(latest.body.messages.map((m) => m.text), ['message 4', 'message 5']);
  assert.equal(latest.body.hasMore, true);
  const older = await customer.get(chatUrl(b.id)).query({ limit: 2, before: latest.body.messages[0].id }).expect(200);
  assert.deepEqual(older.body.messages.map((m) => m.text), ['message 2', 'message 3']);
});

test('phone numbers and e-mails are hidden until the provider accepts (EC-19)', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const tries = ['Call me on 98765 43210', 'my no is +91-98765-43210', 'write to me.here@gmail.com'];
  for (const text of tries) {
    const res = await customer.post(chatUrl(b.id)).send({ text }).expect(201);
    assert.equal(res.body.redacted, true, text);
    assert.doesNotMatch(res.body.text, /98765|gmail/);
  }
  const plain = await customer.post(chatUrl(b.id)).send({ text: 'Flat 302, near gate 2' }).expect(201);
  assert.equal(plain.body.redacted, false);

  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  const after = await customer.post(chatUrl(b.id)).send({ text: 'Call me on 98765 43210' }).expect(201);
  assert.equal(after.body.text, 'Call me on 98765 43210');
  assert.equal(after.body.redacted, false);
});
