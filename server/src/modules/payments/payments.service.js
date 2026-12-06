import mongoose from 'mongoose';
import { PAYMENT_METHODS, ROLES } from '../../config/constants.js';
import { AppError, badRequest, conflict, notFound } from '../../utils/errors.js';
import { EVENTS, publish } from '../../utils/events.js';
import { Payment } from './payment.model.js';
import { PAYMENT_STATUS, canPay, setInitialPaymentStatus, transitionPayment } from './payment.state.js';
import { computeCharges, totalOf } from './payment.amount.js';
import { gateway } from './gateway.js';
import { openCashComplaint } from './cash.dispute.js';
import { logger } from '../../utils/logger.js';
import { completedAt, loadBookingFor } from '../bookings/bookings.service.js';
import { BOOKING_STATUS } from '../bookings/booking.state.js';

const invoiceNumber = (b) => `KS-${b.date.replaceAll('-', '')}-${String(b._id).slice(-6).toUpperCase()}`;

// A COMPLETED booking gets exactly one payment (unique index on bookingId).
// Created by the completion event and, as a safety net, on first access.
export async function ensurePayment(booking) {
  if (booking.status !== BOOKING_STATUS.COMPLETED) {
    throw conflict('PAYMENT_NOT_OPEN', 'Payment opens once the job is completed');
  }
  const existing = await Payment.findOne({ bookingId: booking._id });
  if (existing) return existing;
  const lineItems = computeCharges(booking);
  const payment = new Payment({
    bookingId: booking._id,
    customerId: booking.customerId,
    providerUserId: booking.providerUserId,
    invoiceNo: invoiceNumber(booking),
    lineItems,
    amountPaise: totalOf(lineItems),
    gateway: gateway.name,
  });
  setInitialPaymentStatus(payment, completedAt(booking));
  try {
    await payment.save();
    return payment;
  } catch (err) {
    if (err?.code === 11000) return Payment.findOne({ bookingId: booking._id });
    throw err;
  }
}

async function paymentFor(user, bookingId) {
  const booking = await loadBookingFor(user, bookingId);
  return { booking, payment: await ensurePayment(booking) };
}

export const paymentView = (p) => {
  const { history, ...rest } = p.toJSON();
  return { ...rest, cashRecorded: Boolean(p.cash?.recordedAt), provider: gateway.name, lastEvent: history.at(-1) ?? null };
};

// Turns a concurrent update into a clear 409 instead of a lost write.
async function save(payment, { announce = true } = {}) {
  try {
    await payment.save();
  } catch (err) {
    if (err instanceof mongoose.Error.VersionError) {
      throw conflict('PAYMENT_CHANGED', 'This payment was just updated. Refresh and try again.');
    }
    throw err;
  }
  if (announce) publish(EVENTS.PAYMENT_CHANGED, { payment: payment.toJSON() });
}

function mustBe(user, role) {
  if (user.role !== role) {
    throw new AppError(403, 'FORBIDDEN', role === ROLES.CUSTOMER ? 'Only the customer can do this' : 'Only the provider can do this');
  }
}

function assertPayable(payment) {
  if (!canPay(payment)) throw conflict('ALREADY_PAID', 'This booking is already paid');
}

export async function getPayment(user, bookingId) {
  return paymentView((await paymentFor(user, bookingId)).payment);
}

export async function createOrder(user, bookingId, now) {
  mustBe(user, ROLES.CUSTOMER);
  const { payment } = await paymentFor(user, bookingId);
  assertPayable(payment);
  const order = await gateway.createOrder({ amountPaise: payment.amountPaise, receipt: payment.invoiceNo });
  payment.orderId = order.orderId;
  payment.history.push({ status: payment.status, action: 'order', at: now, note: order.orderId });
  await save(payment, { announce: false });
  return { ...gateway.publicConfig(), orderId: order.orderId, amountPaise: payment.amountPaise, currency: 'INR', invoiceNo: payment.invoiceNo };
}

// Called with what the checkout returned to the browser. Nothing is trusted
// until the signature checks out on the server (R6.9).
export async function verifyOnline(user, bookingId, { orderId, paymentId, signature }, now) {
  mustBe(user, ROLES.CUSTOMER);
  const { payment } = await paymentFor(user, bookingId);
  if (payment.status === PAYMENT_STATUS.PAID && payment.gatewayPaymentId === paymentId) return paymentView(payment);
  assertPayable(payment);
  if (!payment.orderId || payment.orderId !== orderId) throw badRequest('This order does not belong to this booking');
  if (!gateway.verifyPayment({ orderId, paymentId, signature })) {
    throw new AppError(400, 'BAD_SIGNATURE', 'The payment could not be verified');
  }
  transitionPayment(payment, 'pay', { at: now, method: PAYMENT_METHODS.ONLINE, note: paymentId });
  payment.gatewayPaymentId = paymentId;
  await save(payment);
  return paymentView(payment);
}

// Test checkout, only when PAYMENT_PROVIDER=mock. A declined test payment is
// recorded as FAILED, the way a real gateway's failure webhook would be.
export async function mockCheckout(user, bookingId, { orderId, outcome }, now) {
  if (gateway.name !== 'mock') throw notFound('Test checkout');
  mustBe(user, ROLES.CUSTOMER);
  const { payment } = await paymentFor(user, bookingId);
  assertPayable(payment);
  if (payment.orderId !== orderId) throw badRequest('This order does not belong to this booking');
  const result = gateway.checkout(orderId, outcome);
  if (result.failed) {
    transitionPayment(payment, 'fail', { at: now, note: result.reason });
    await save(payment);
  }
  return result;
}

export async function handleWebhook(rawBody, signature, body, now) {
  if (!gateway.verifyWebhook(rawBody, signature)) {
    throw new AppError(400, 'BAD_SIGNATURE', 'Webhook signature is not valid');
  }
  const event = gateway.parseWebhook(body);
  const payment = event.orderId ? await Payment.findOne({ orderId: event.orderId }) : null;
  const decision = webhookDecision(payment, event);
  if (decision !== 'apply') {
    if (decision === 'AMOUNT_MISMATCH') logger.warn(`Webhook amount ${event.amount} does not match payment ${payment.id} (${payment.amountPaise})`);
    return { handled: false, reason: decision };
  }
  if (event.type === 'payment.captured') {
    transitionPayment(payment, 'pay', { at: now, method: PAYMENT_METHODS.ONLINE, note: event.paymentId });
    payment.gatewayPaymentId = event.paymentId;
  } else if (event.type === 'payment.failed') {
    transitionPayment(payment, 'fail', { at: now, note: event.reason });
  } else {
    return { handled: false };
  }
  await save(payment);
  return { handled: true };
}

// Whether a signed webhook may change this payment. A capture for a different
// amount than is due is never applied, even with a valid signature (EC-22).
export function webhookDecision(payment, event) {
  if (!payment) return 'UNKNOWN_ORDER';
  if (!canPay(payment)) return 'ALREADY_SETTLED';
  if (!['payment.captured', 'payment.failed'].includes(event.type)) return 'IGNORED_EVENT';
  if (event.type === 'payment.captured' && event.amount !== payment.amountPaise) return 'AMOUNT_MISMATCH';
  return 'apply';
}

// Cash needs both sides: the provider records it, then the customer confirms (paper V-C).
export async function recordCash(user, bookingId, now) {
  mustBe(user, ROLES.PROVIDER);
  const { payment } = await paymentFor(user, bookingId);
  assertPayable(payment);
  payment.cash = { recordedAt: now, recordedBy: user.id };
  payment.history.push({ status: payment.status, action: 'cashRecorded', at: now });
  await save(payment);
  return paymentView(payment);
}

export async function confirmCash(user, bookingId, now) {
  mustBe(user, ROLES.CUSTOMER);
  const { payment } = await paymentFor(user, bookingId);
  assertPayable(payment);
  if (!payment.cash?.recordedAt) throw conflict('NO_CASH_RECORDED', 'The provider has not recorded a cash payment yet');
  transitionPayment(payment, 'pay', { at: now, method: PAYMENT_METHODS.CASH, note: 'Cash confirmed by customer' });
  await save(payment);
  return paymentView(payment);
}

// The customer says the cash the provider recorded was never paid (EC-23). The
// record is cleared, and a complaint goes to the admins to sort out.
export async function denyCash(user, bookingId, now) {
  mustBe(user, ROLES.CUSTOMER);
  const { booking, payment } = await paymentFor(user, bookingId);
  assertPayable(payment);
  if (!payment.cash?.recordedAt) throw conflict('NO_CASH_RECORDED', 'The provider has not recorded a cash payment');
  payment.cash = undefined;
  payment.history.push({ status: payment.status, action: 'cashDenied', at: now, note: 'Customer says no cash was paid' });
  await save(payment);
  await openCashComplaint(booking, now);
  return paymentView(payment);
}

export { paymentFor };
