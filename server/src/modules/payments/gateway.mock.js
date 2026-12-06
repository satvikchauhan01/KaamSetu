import crypto from 'node:crypto';

// A stand-in for a real gateway (R1.5). It signs its "checkout" results exactly
// the way Razorpay does (HMAC of "orderId|paymentId"), so the verification code
// path is the same for both. No money moves; the UI says so.
const secret = crypto.randomBytes(32);
const hex = () => crypto.randomBytes(8).toString('hex');
const sign = (orderId, paymentId) => crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

export const mockGateway = {
  name: 'mock',
  publicConfig: () => ({ provider: 'mock' }),

  async createOrder({ amountPaise }) {
    return { orderId: `mock_order_${hex()}`, amountPaise, currency: 'INR' };
  },

  // Plays the part of the hosted checkout page: what the browser would get back.
  checkout(orderId, outcome) {
    if (outcome !== 'success') return { failed: true, reason: 'Payment declined in the test checkout' };
    const paymentId = `mock_pay_${hex()}`;
    return { orderId, paymentId, signature: sign(orderId, paymentId) };
  },

  verifyPayment({ orderId, paymentId, signature }) {
    const expected = Buffer.from(sign(orderId, paymentId));
    const given = Buffer.from(String(signature ?? ''));
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  },

  verifyWebhook: () => false, // the mock has no webhooks
};
