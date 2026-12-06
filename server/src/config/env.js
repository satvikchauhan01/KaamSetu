// The only file allowed to read process.env (Rule Book R3.5).
import dotenv from 'dotenv';

if (process.env.NODE_ENV !== 'test') dotenv.config({ quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

export const envWarnings = [];

function secret(name) {
  const value = process.env[name];
  if (value && !value.startsWith('change-me')) return value;
  if (isProduction) throw new Error(`${name} must be set in production`);
  envWarnings.push(`${name} is not set; using an insecure development value`);
  return `dev-only-${name.toLowerCase()}`;
}

// Fail fast on settings that would silently break a real deployment (EC-34).
if (isProduction && !process.env.CLIENT_URL) throw new Error('CLIENT_URL must be set in production');
const sameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
if (!['lax', 'strict', 'none'].includes(sameSite)) throw new Error('COOKIE_SAMESITE must be lax, strict or none');
const cookieSecure = process.env.COOKIE_SECURE === 'true';
if (sameSite === 'none' && !cookieSecure) throw new Error('COOKIE_SAMESITE=none needs COOKIE_SECURE=true');

const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
const paymentProvider = process.env.PAYMENT_PROVIDER || 'mock';
if (!['mock', 'razorpay'].includes(paymentProvider)) throw new Error('PAYMENT_PROVIDER must be mock or razorpay');
if (paymentProvider === 'razorpay'
  && !(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET)) {
  throw new Error('PAYMENT_PROVIDER=razorpay needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET');
}
const emailProvider = process.env.EMAIL_PROVIDER || (isTest || isProduction ? 'mock' : 'log');
if (isProduction && ['mock', 'log'].includes(emailProvider)) envWarnings.push('No real e-mail provider: password-reset links are not delivered');
if (isProduction && paymentProvider === 'mock') envWarnings.push('PAYMENT_PROVIDER=mock: payments use the test checkout and no real money moves');
// How many proxies sit in front of the server, so req.ip (used by rate limits) is the
// visitor and not a proxy. 1 = Render alone; 2 = Vercel rewrites, then Render.
const trustProxy = Number(process.env.TRUST_PROXY ?? 1);
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) throw new Error('TRUST_PROXY must be a whole number from 0 to 5');
// M3 classifier (paper VI-C). Off by default: the owner chose built-in classification only.
const classifierLlm = process.env.CLASSIFIER_LLM || 'off';
if (!['off', 'anthropic'].includes(classifierLlm)) throw new Error('CLASSIFIER_LLM must be off or anthropic');

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27018/kaamsetu?replicaSet=rs0',
  jwtSecret: secret('JWT_SECRET'),
  otpSecret: secret('OTP_SECRET'),
  // Several origins may be given, separated by commas (e.g. a preview and a live site).
  // A browser's Origin never ends in "/", so "https://x.vercel.app/" is read as "https://x.vercel.app".
  clientUrl: clientUrl.split(',')[0].trim().replace(/\/+$/, ''),
  clientOrigins: clientUrl.split(',').map((o) => o.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean),
  cookieSecure,
  cookieSameSite: sameSite,
  trustProxy,
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  rateLimitEnabled: process.env.RATE_LIMIT_ENABLED !== 'false',
  logLevel: process.env.LOG_LEVEL || 'info',
  // mock: kept in memory (tests). log: written to the server log, so password-reset
  // links can be followed in development. A real SMTP adapter is not built yet.
  emailProvider,
  emailFrom: process.env.EMAIL_FROM || 'KaamSetu <no-reply@kaamsetu.local>',
  // mock: built-in test checkout, no account needed. razorpay: Razorpay test or live keys.
  paymentProvider,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  // off: built-in M2 / M1 only. anthropic: ask Claude when M2 is unsure. The Anthropic SDK finds
  // its own credentials (`ant auth login` or ANTHROPIC_API_KEY), so no key is read here.
  classifierLlm,
  classifierLlmModel: process.env.CLASSIFIER_LLM_MODEL || 'claude-opus-5-5',
});
