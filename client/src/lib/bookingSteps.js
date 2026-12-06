// The progress bar on a booking page, worked out from its status and history.
// Pure, so the rules can be tested (R7.5).
import { tr } from './i18nText.js';

const FLOW = ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'QUOTED', 'IN_PROGRESS', 'COMPLETED'];
export const ENDED = ['REJECTED', 'EXPIRED', 'CANCELLED'];

const LABEL = {
  PENDING: 'Requested', ACCEPTED: 'Accepted', ON_THE_WAY: 'On the way', QUOTED: 'Quote',
  IN_PROGRESS: 'Working', COMPLETED: 'Done', REJECTED: 'Declined', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
};

// Each step is { status, label, state } with state one of
// done | current | todo | skipped | stopped.
export function bookingSteps(b) {
  const inspection = b.service?.pricingModel === 'INSPECTION';
  const flow = FLOW.filter((s) => inspection || s !== 'QUOTED');
  const seen = new Set((b.history ?? []).map((h) => h.status));
  seen.add(b.status);

  if (ENDED.includes(b.status)) {
    const reached = flow.filter((s) => seen.has(s));
    return [
      ...reached.map((s) => ({ status: s, label: tr(LABEL[s]), state: 'done' })),
      { status: b.status, label: tr(LABEL[b.status]), state: 'stopped' },
    ];
  }

  const at = flow.indexOf(b.status);
  return flow.map((s, i) => {
    let state = 'todo';
    if (i < at) state = seen.has(s) || s !== 'IN_PROGRESS' ? 'done' : 'skipped';
    else if (i === at) state = s === 'COMPLETED' ? 'done' : 'current';
    return { status: s, label: tr(LABEL[s]), state };
  });
}

// What the person looking at the booking should do now, in one line.
export function nextStepHint(b, role) {
  const hint = hintFor(b, role);
  return hint ? tr(hint) : '';
}

function hintFor(b, role) {
  const quoteOpen = b.status === 'QUOTED' && !b.quote?.decision;
  if (role === 'customer') {
    return {
      PENDING: 'The provider has 15 minutes to accept. Your slot is held until then.',
      ACCEPTED: 'Confirmed. Share the start code only when the provider is at your door.',
      ON_THE_WAY: 'The provider is on the way. Keep the start code ready.',
      QUOTED: quoteOpen ? 'The provider sent a quote. Approve it to start, or pay only the visit charge.' : 'Quote approved. Share the start code to begin the work.',
      IN_PROGRESS: 'Work is going on. Share the finish code only when you are happy with it.',
      COMPLETED: 'Job done. Pay, download the invoice and leave a review.',
    }[b.status];
  }
  if (role === 'provider') {
    return {
      PENDING: 'New request. Accept within 15 minutes or it expires.',
      ACCEPTED: 'Tap "I am on my way" on the booking day when you leave.',
      ON_THE_WAY: b.service?.pricingModel === 'INSPECTION' ? 'Check the problem and send a quote.' : 'Ask the customer for the start code at the door.',
      QUOTED: quoteOpen ? 'Waiting for the customer to approve your quote.' : 'Quote approved. Ask for the start code.',
      IN_PROGRESS: 'When the work is done, ask the customer for the finish code.',
      COMPLETED: 'Job done. Record cash if you were paid in cash.',
    }[b.status];
  }
  return '';
}
