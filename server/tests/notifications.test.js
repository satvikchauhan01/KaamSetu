import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { clearMockOutbox, mockOutbox } from '../src/modules/notifications/email.adapter.js';
import { expireStaleHolds } from '../src/modules/bookings/expiry.service.js';

const { app, clock } = appWithClock();
let provider;
let customer;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clearMockOutbox();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  customer = (await registerAs(app, 'customer', { email: 'asha.test@example.com' })).agent;
});

const inbox = async (agent, query) => (await agent.get('/api/v1/notifications').query(query ?? {}).expect(200)).body;

test('a new booking notifies the provider; acceptance notifies the customer', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await settled();
  const forProvider = await inbox(provider.agent);
  assert.equal(forProvider.unread, 1);
  assert.equal(forProvider.notifications[0].title, 'New booking request');
  assert.equal(forProvider.notifications[0].link, `/bookings/${b.id}`);
  assert.equal((await inbox(customer)).unread, 0, 'the actor is not notified about their own action');

  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  await settled();
  const forCustomer = await inbox(customer);
  assert.equal(forCustomer.notifications[0].title, 'Booking confirmed');
  assert.match(forCustomer.notifications[0].body, /Fan installation/);
});

test('important events are e-mailed only to users who gave an e-mail address', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post(`/api/v1/bookings/${b.id}/accept`).expect(200);
  await settled();
  const mails = mockOutbox();
  assert.equal(mails.length, 1, 'the provider has no e-mail, so only the confirmation goes out');
  assert.equal(mails[0].to, 'asha.test@example.com');
  assert.equal(mails[0].subject, 'KaamSetu: Booking confirmed');
});

test('an expired request tells both sides', async () => {
  await book(customer, { serviceId: provider.fixed.id }).expect(201);
  clock.advanceMinutes(16);
  await expireStaleHolds(clock.t);
  await settled();
  assert.equal((await inbox(customer)).notifications[0].title, 'Request expired');
  assert.deepEqual((await inbox(provider.agent)).notifications.map((n) => n.title), ['Request missed', 'New booking request']);
});

test('chat messages collapse into one unread notice per booking', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await provider.agent.post('/api/v1/notifications/read-all').expect(200);
  for (const text of ['Hi', 'Are you coming?', 'Gate code is 4521']) {
    await customer.post(`/api/v1/bookings/${b.id}/messages`).send({ text }).expect(201);
    await settled();
  }
  let box = await inbox(provider.agent, { unreadOnly: 'true' });
  assert.equal(box.unread, 1);
  assert.equal(box.notifications[0].body, 'Gate code is 4521');

  await provider.agent.post(`/api/v1/notifications/${box.notifications[0].id}/read`).expect(200);
  await customer.post(`/api/v1/bookings/${b.id}/messages`).send({ text: 'Thanks' }).expect(201);
  await settled();
  box = await inbox(provider.agent, { unreadOnly: 'true' });
  assert.equal(box.unread, 1, 'a read notice is not reused');
  assert.equal(box.notifications[0].body, 'Thanks');
});

test('users can only read and mark their own notifications', async () => {
  await book(customer, { serviceId: provider.fixed.id }).expect(201);
  await settled();
  const [mine] = (await inbox(provider.agent)).notifications;
  await customer.post(`/api/v1/notifications/${mine.id}/read`).expect(404);
  await customer.post('/api/v1/notifications/bad-id/read').expect(400);
  await request(app).get('/api/v1/notifications').expect(401);
  const done = await provider.agent.post('/api/v1/notifications/read-all').expect(200);
  assert.equal(done.body.updated, 1);
  assert.equal((await inbox(provider.agent)).unread, 0);
});

test('read notifications are cleaned up after 90 days by a TTL index (EC-30)', async () => {
  const { Notification } = await import('../src/modules/notifications/notification.model.js');
  await Notification.syncIndexes();
  const ttl = (await Notification.collection.indexes()).find((i) => i.expireAfterSeconds !== undefined);
  assert.deepEqual([ttl.key, ttl.expireAfterSeconds], [{ readAt: 1 }, 90 * 24 * 60 * 60]);
});
