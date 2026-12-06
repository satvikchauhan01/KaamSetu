// Unit tests for the Razorpay adapter. Razorpay itself is never called: the
// signatures are computed here the way Razorpay documents them, and fetch is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRazorpayGateway } from '../src/modules/payments/gateway.razorpay.js';

const keys = { keyId: 'rzp_test_abc', keySecret: 'secret_123', webhookSecret: 'whsec_456' };
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');

test('checkout signatures are HMAC(key_secret, "order_id|payment_id")', () => {
  const rp = createRazorpayGateway(keys);
  const signature = hmac(keys.keySecret, 'order_1|pay_1');
  assert.equal(rp.verifyPayment({ orderId: 'order_1', paymentId: 'pay_1', signature }), true);
  assert.equal(rp.verifyPayment({ orderId: 'order_1', paymentId: 'pay_2', signature }), false);
  assert.equal(rp.verifyPayment({ orderId: 'order_1', paymentId: 'pay_1', signature: 'short' }), false);
});

test('webhooks are verified over the exact raw body', () => {
  const rp = createRazorpayGateway(keys);
  const raw = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_9', order_id: 'order_9' } } } }));
  const signature = hmac(keys.webhookSecret, raw);
  assert.equal(rp.verifyWebhook(raw, signature), true);
  assert.equal(rp.verifyWebhook(Buffer.from(`${raw} `), signature), false, 'one extra byte breaks it');
  assert.equal(rp.verifyWebhook(raw, undefined), false);
  assert.deepEqual(rp.parseWebhook(JSON.parse(raw)), {
    type: 'payment.captured', orderId: 'order_9', paymentId: 'pay_9', amount: undefined, reason: undefined,
  });
});

test('orders are created with paise, INR and basic auth', async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => ({ id: 'order_xyz', amount: 29900, currency: 'INR' }) };
  };
  const rp = createRazorpayGateway({ ...keys, fetchImpl });
  const order = await rp.createOrder({ amountPaise: 29900, receipt: 'KS-20261102-ABCDEF' });
  assert.deepEqual(order, { orderId: 'order_xyz', amountPaise: 29900, currency: 'INR' });
  assert.equal(seen.url, 'https://api.razorpay.com/v1/orders');
  assert.equal(seen.init.headers.Authorization, `Basic ${Buffer.from('rzp_test_abc:secret_123').toString('base64')}`);
  assert.deepEqual(JSON.parse(seen.init.body), { amount: 29900, currency: 'INR', receipt: 'KS-20261102-ABCDEF' });
});

test('gateway errors become 502 errors, not crashes', async () => {
  const refused = createRazorpayGateway({ ...keys, fetchImpl: async () => ({ ok: false }) });
  await assert.rejects(refused.createOrder({ amountPaise: 100, receipt: 'r' }), (e) => e.status === 502 && e.code === 'GATEWAY_ERROR');
  const down = createRazorpayGateway({ ...keys, fetchImpl: async () => { throw new Error('ECONNRESET'); } });
  await assert.rejects(down.createOrder({ amountPaise: 100, receipt: 'r' }), (e) => e.code === 'GATEWAY_UNREACHABLE');
});
