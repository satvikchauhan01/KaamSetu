import { VERIFICATION } from '../../config/constants.js';
import { conflict } from '../../utils/errors.js';

const { UNSUBMITTED, PENDING, VERIFIED, REJECTED } = VERIFICATION;

// The only place a provider's verification status may change (R4.3).
const TRANSITIONS = {
  submit: { from: [UNSUBMITTED, REJECTED], to: PENDING },
  approve: { from: [PENDING], to: VERIFIED },
  reject: { from: [PENDING, VERIFIED], to: REJECTED },
};

export function canApplyVerification(provider, action) {
  return TRANSITIONS[action].from.includes(provider.verification.status);
}

export function applyVerification(provider, action, { by, note = '' } = {}) {
  const t = TRANSITIONS[action];
  if (!t.from.includes(provider.verification.status)) {
    throw conflict('INVALID_TRANSITION', `Cannot ${action} a provider whose verification is ${provider.verification.status}`);
  }
  provider.verification.status = t.to;
  provider.verification.note = note;
  if (action !== 'submit') {
    provider.verification.reviewedAt = new Date();
    provider.verification.reviewedBy = by;
  }
  return provider;
}
