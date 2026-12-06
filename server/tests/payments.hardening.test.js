// Payment edge cases: disputed cash, forgotten payments, and webhooks that do
// not match the order (docs/EDGE_CASES.md EC-22 to EC-24).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { Payment } from '../src/modules/payments/payment.model.js';
import { remindUnpaid } from '../src/modules/payments/payments.sweep.js';
import { webhookDecision } from '../src/modules/payments/payments.service.js';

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

const pay = (id) => `/api/v1/payments/${id}`;

test('a customer can dispute recorded cash, which opens a complaint for the admins', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await customer.post(`${pay(id)}/cash/deny`).expect(409);
  await provider.agent.post(`${pay(id)}/cash`).expect(200);
  await provider.agent.post(`${pay(id)}/cash/deny`).expect(403);

  const denied = await customer.post(`${pay(id)}/cash/deny`).expect(200);
  assert.deepEqual([denied.body.status, denied.body.cashRecorded], ['UNPAID', false]);
  await settled();
  const admin = (await loginAsNewAdmin(app)).agent;
  const issues = (await admin.get('/api/v1/issues').expect(200)).body.issues;
  assert.equal(issues.length, 1);
  assert.match(issues[0].description, /Payment dispute/);
  const inbox = (await provider.agent.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.ok(inbox.some((n) => /disputed|says no cash/i.test(`${n.title} ${n.body}`)));

  // A second dispute on the same booking does not open a second complaint.
  await provider.agent.post(`${pay(id)}/cash`).expect(200);
  await customer.post(`${pay(id)}/cash/deny`).expect(200);
  await settled();
  assert.equal((await admin.get('/api/v1/issues').expect(200)).body.issues.length, 1);
});

test('an unpaid job gets one reminder a day after completion', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  assert.equal(await remindUnpaid(clock.t), 0, 'too early');
  const later = new Date(Date.now() + 25 * 60 * 60 * 1000); // payments are stamped with the real clock
  assert.equal(await remindUnpaid(later), 1);
  assert.equal(await remindUnpaid(later), 0, 'only once');
  await settled();
  const inbox = (await customer.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.equal(inbox[0].title, 'Payment pending');
  assert.ok((await Payment.findOne({ bookingId: id })).reminderSentAt);
});

test('webhooks are applied only for a known, open order with the right amount', () => {
  const open = { status: 'UNPAID', amountPaise: 29900 };
  assert.equal(webhookDecision(null, { type: 'payment.captured', amount: 29900 }), 'UNKNOWN_ORDER');
  assert.equal(webhookDecision({ ...open, status: 'PAID' }, { type: 'payment.captured', amount: 29900 }), 'ALREADY_SETTLED');
  assert.equal(webhookDecision(open, { type: 'refund.created' }), 'IGNORED_EVENT');
  assert.equal(webhookDecision(open, { type: 'payment.captured', amount: 100 }), 'AMOUNT_MISMATCH');
  assert.equal(webhookDecision(open, { type: 'payment.captured', amount: 29900 }), 'apply');
  assert.equal(webhookDecision(open, { type: 'payment.failed' }), 'apply');
});

test('a payment lost with its completion event is created on first access (EC-40)', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await settled();
  await Payment.deleteMany({ bookingId: id });
  const res = await customer.get(pay(id)).expect(200);
  assert.deepEqual([res.body.status, res.body.amountPaise], ['UNPAID', 29900]);
  assert.equal(await Payment.countDocuments({ bookingId: id }), 1);
});
