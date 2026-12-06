// Payment state machine (R4.3, R4.4). Kept apart from the booking's status:
// a failed payment never changes the job, and a job is never "done" because of money.
import { PAYMENT_METHODS } from '../../config/constants.js';
import { conflict } from '../../utils/errors.js';

export const PAYMENT_STATUS = Object.freeze({ UNPAID: 'UNPAID', PAID: 'PAID', FAILED: 'FAILED' });
const { UNPAID, PAID, FAILED } = PAYMENT_STATUS;

// PAID is final: refunds are outside this project's scope (written down in the roadmap).
const TRANSITIONS = Object.freeze({
  pay: { from: [UNPAID, FAILED], to: PAID },
  fail: { from: [UNPAID, FAILED], to: FAILED },
});

export const canPay = (payment) => TRANSITIONS.pay.from.includes(payment.status);

// Nothing to pay (a free warranty revisit, a free inspection that was declined)
// is recorded as PAID with method NONE, so every completed job ends settled.
export function setInitialPaymentStatus(payment, at) {
  if (payment.amountPaise === 0) {
    payment.status = PAID;
    payment.method = PAYMENT_METHODS.NONE;
    payment.paidAt = at;
  } else {
    payment.status = UNPAID;
  }
  payment.history.push({ status: payment.status, action: 'create', at });
}

export function transitionPayment(payment, action, { at, method, note } = {}) {
  const t = TRANSITIONS[action];
  if (!t.from.includes(payment.status)) {
    throw conflict('INVALID_PAYMENT_TRANSITION', `Cannot ${action} a payment that is ${payment.status}`);
  }
  payment.status = t.to;
  if (action === 'pay') {
    payment.method = method;
    payment.paidAt = at;
  }
  payment.history.push({ status: t.to, action, at, note });
}
