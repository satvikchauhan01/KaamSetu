import crypto from 'node:crypto';
import { AppError } from '../../utils/errors.js';

const hmacHex = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Razorpay over its REST API with fetch, so no SDK is needed (R1.4).
// fetchImpl is injectable so tests can check requests without calling Razorpay.
export function createRazorpayGateway({ keyId, keySecret, webhookSecret, fetchImpl = fetch }) {
  return {
    name: 'razorpay',
    publicConfig: () => ({ provider: 'razorpay', keyId }),

    async createOrder({ amountPaise, receipt }) {
      let res;
      try {
        res = await fetchImpl('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40) }),
        });
      } catch {
        throw new AppError(502, 'GATEWAY_UNREACHABLE', 'Could not reach the payment gateway');
      }
      if (!res.ok) throw new AppError(502, 'GATEWAY_ERROR', 'The payment gateway did not accept the order');
      const order = await res.json();
      return { orderId: order.id, amountPaise: order.amount, currency: order.currency };
    },

    // Signature sent to the browser after checkout: HMAC(key_secret, "order_id|payment_id").
    verifyPayment({ orderId, paymentId, signature }) {
      return safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
    },

    // Webhooks are signed over the exact raw body with the webhook secret (R6.9).
    verifyWebhook(rawBody, signature) {
      if (!rawBody || !signature) return false;
      return safeEqual(hmacHex(webhookSecret, rawBody), signature);
    },

    parseWebhook(body) {
      const entity = body?.payload?.payment?.entity ?? {};
      return {
        type: body?.event, orderId: entity.order_id, paymentId: entity.id, amount: entity.amount, reason: entity.error_description,
      };
    },
  };
}
