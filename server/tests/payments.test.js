import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock, book, completeBooking, setupProvider } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { Payment } from '../src/modules/payments/payment.model.js';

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

// Runs a booking up to IN_PROGRESS so the caller can control timing and quotes.
async function startJob(serviceId, startUnit = 21) {
  const { body: b } = await book(customer, { serviceId, startUnit }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.agent.post(`${url}/accept`).expect(200);
  await provider.agent.post(`${url}/depart`).expect(200);
  return { id: b.id, url };
}
const otp = async (url) => (await customer.get(`${url}/otp`).expect(200)).body.otp;

test('payment opens only after the job is completed', async () => {
  const { body: b } = await book(customer, { serviceId: provider.fixed.id }).expect(201);
  const res = await customer.get(pay(b.id)).expect(409);
  assert.equal(res.body.error.code, 'PAYMENT_NOT_OPEN');
});

test('a completed fixed-price job owes the listed price', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await settled();
  const { body } = await customer.get(pay(id)).expect(200);
  assert.equal(body.status, 'UNPAID');
  assert.equal(body.amountPaise, 29900);
  assert.match(body.invoiceNo, /^KS-20261102-[0-9A-F]{6}$/);
  assert.equal((await provider.agent.get(pay(id)).expect(200)).body.amountPaise, 29900);
});

test('online payment with the test checkout: order, checkout, verify', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  const order = await customer.post(`${pay(id)}/order`).expect(201);
  assert.equal(order.body.provider, 'mock');
  assert.match(order.body.orderId, /^mock_order_/);
  const checkout = await customer.post(`${pay(id)}/mock-checkout`).send({ orderId: order.body.orderId, outcome: 'success' }).expect(200);

  const tampered = { ...checkout.body, signature: checkout.body.signature.replace(/.$/, (c) => (c === '0' ? '1' : '0')) };
  assert.equal((await customer.post(`${pay(id)}/verify`).send(tampered).expect(400)).body.error.code, 'BAD_SIGNATURE');
  await customer.post(`${pay(id)}/verify`).send({ ...checkout.body, orderId: 'mock_order_other' }).expect(400);

  const paid = await customer.post(`${pay(id)}/verify`).send(checkout.body).expect(200);
  assert.equal(paid.body.status, 'PAID');
  assert.equal(paid.body.method, 'ONLINE');
  await customer.post(`${pay(id)}/verify`).send(checkout.body).expect(200); // same payment again is fine
  assert.equal((await customer.post(`${pay(id)}/order`).expect(409)).body.error.code, 'ALREADY_PAID');
  await settled();
  const inbox = (await provider.agent.get('/api/v1/notifications').expect(200)).body.notifications;
  assert.ok(inbox.some((n) => n.title === 'Payment received'));
});

test('a declined payment is FAILED and can be retried', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  const first = await customer.post(`${pay(id)}/order`).expect(201);
  const declined = await customer.post(`${pay(id)}/mock-checkout`).send({ orderId: first.body.orderId, outcome: 'failure' }).expect(200);
  assert.equal(declined.body.failed, true);
  assert.equal((await customer.get(pay(id)).expect(200)).body.status, 'FAILED');

  const second = await customer.post(`${pay(id)}/order`).expect(201);
  assert.notEqual(second.body.orderId, first.body.orderId);
  const ok = await customer.post(`${pay(id)}/mock-checkout`).send({ orderId: second.body.orderId, outcome: 'success' }).expect(200);
  assert.equal((await customer.post(`${pay(id)}/verify`).send(ok.body).expect(200)).body.status, 'PAID');
});

test('cash needs the provider to record it and the customer to confirm', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  assert.equal((await customer.post(`${pay(id)}/cash/confirm`).expect(409)).body.error.code, 'NO_CASH_RECORDED');
  await customer.post(`${pay(id)}/cash`).expect(403);
  const recorded = await provider.agent.post(`${pay(id)}/cash`).expect(200);
  assert.equal(recorded.body.status, 'UNPAID', 'recording alone does not settle it');
  assert.equal(recorded.body.cashRecorded, true);
  await provider.agent.post(`${pay(id)}/cash/confirm`).expect(403);
  const done = await customer.post(`${pay(id)}/cash/confirm`).expect(200);
  assert.deepEqual([done.body.status, done.body.method], ['PAID', 'CASH']);
});

test('two confirmations at the same moment settle the payment once', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  await provider.agent.post(`${pay(id)}/cash`).expect(200);
  const results = await Promise.all([customer.post(`${pay(id)}/cash/confirm`), customer.post(`${pay(id)}/cash/confirm`)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const saved = await Payment.findOne({ bookingId: id });
  assert.equal(saved.history.filter((h) => h.action === 'pay').length, 1);
});

test('hourly jobs are billed on OTP-confirmed time, rounded up to 30 minutes', async () => {
  const { id, url } = await startJob(provider.hourly.id); // Rs. 400 per hour
  await provider.agent.post(`${url}/start`).send({ otp: await otp(url) }).expect(200);
  clock.advanceMinutes(100);
  await provider.agent.post(`${url}/complete`).send({ otp: await otp(url) }).expect(200);
  const { body } = await customer.get(pay(id)).expect(200);
  assert.equal(body.amountPaise, 80000, '100 minutes is billed as 2 hours');
  assert.match(body.lineItems[0].label, /2 hr at Rs\. 400\/hr/);
});

test('inspection jobs: visit charge plus approved quote, or the visit charge alone', async () => {
  const approved = await startJob(provider.inspection.id);
  await provider.agent.post(`${approved.url}/quote`).send({ items: [{ label: 'New MCB', amountPaise: 45000 }] }).expect(200);
  await customer.post(`${approved.url}/quote/approve`).expect(200);
  await provider.agent.post(`${approved.url}/start`).send({ otp: await otp(approved.url) }).expect(200);
  await provider.agent.post(`${approved.url}/complete`).send({ otp: await otp(approved.url) }).expect(200);
  assert.equal((await customer.get(pay(approved.id)).expect(200)).body.amountPaise, 14900 + 45000);

  const declined = await startJob(provider.inspection.id, 25);
  await provider.agent.post(`${declined.url}/quote`).send({ items: [{ label: 'Rewiring', amountPaise: 300000 }] }).expect(200);
  await customer.post(`${declined.url}/quote/reject`).expect(200);
  const visitOnly = (await customer.get(pay(declined.id)).expect(200)).body;
  assert.deepEqual([visitOnly.amountPaise, visitOnly.lineItems.length], [14900, 1]);
});

test('nothing to pay is recorded as PAID with method NONE', async () => {
  const free = (await provider.agent.post('/api/v1/providers/me/services')
    .send({ category: 'electrician', title: 'Free check', pricingModel: 'INSPECTION', visitChargePaise: 0, durationMinutes: 30 }).expect(201)).body;
  const { url, id } = await startJob(free.id);
  await provider.agent.post(`${url}/quote`).send({ items: [{ label: 'Repair', amountPaise: 50000 }] }).expect(200);
  await customer.post(`${url}/quote/reject`).expect(200);
  const { body } = await customer.get(pay(id)).expect(200);
  assert.deepEqual([body.status, body.method, body.amountPaise], ['PAID', 'NONE', 0]);
});

test('the invoice is a PDF for the two parties only', async () => {
  const id = await completeBooking(customer, provider.agent, provider.fixed.id);
  const res = await customer.get(`${pay(id)}/invoice`).buffer(true).parse((r, cb) => {
    const chunks = [];
    r.on('data', (c) => chunks.push(c));
    r.on('end', () => cb(null, Buffer.concat(chunks)));
  }).expect(200);
  assert.equal(res.headers['content-type'], 'application/pdf');
  assert.equal(res.body.subarray(0, 5).toString(), '%PDF-');
  await provider.agent.get(`${pay(id)}/invoice`).expect(200);
  const stranger = (await registerAs(app, 'customer')).agent;
  await stranger.get(`${pay(id)}/invoice`).expect(404);
});

test('the webhook refuses unsigned calls', async () => {
  const res = await customer.post('/api/v1/payments/webhook/razorpay').send({ event: 'payment.captured' }).expect(400);
  assert.equal(res.body.error.code, 'BAD_SIGNATURE');
});
