import { env } from '../../config/env.js';
import { PAYMENT_PROVIDERS } from '../../config/constants.js';
import { mockGateway } from './gateway.mock.js';
import { createRazorpayGateway } from './gateway.razorpay.js';

function pick() {
  if (!PAYMENT_PROVIDERS.includes(env.paymentProvider)) {
    throw new Error(`PAYMENT_PROVIDER must be one of ${PAYMENT_PROVIDERS.join(', ')}`);
  }
  if (env.paymentProvider === 'mock') return mockGateway;
  const { razorpayKeyId: keyId, razorpayKeySecret: keySecret, razorpayWebhookSecret: webhookSecret } = env;
  if (!keyId || !keySecret || !webhookSecret) {
    throw new Error('PAYMENT_PROVIDER=razorpay needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET');
  }
  return createRazorpayGateway({ keyId, keySecret, webhookSecret });
}

export const gateway = pick();
