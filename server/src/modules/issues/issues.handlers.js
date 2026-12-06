import { EVENTS, publish, subscribe } from '../../utils/events.js';
import { Issue } from './issue.model.js';
import { ISSUE_SYSTEM, canTransitionIssue, transitionIssue } from './issue.state.js';

// Follows the revisit booking: done -> issue resolved; rejected, expired or
// cancelled -> issue open again so the customer can pick another time.
const OUTCOMES = {
  complete: 'revisitDone', adminComplete: 'revisitDone',
  reject: 'revisitFailed', expire: 'revisitFailed', cancel: 'revisitFailed',
  noShow: 'revisitFailed', systemCancel: 'revisitFailed', adminCancel: 'revisitFailed',
};

async function onBookingChanged({ booking, action }) {
  const outcome = OUTCOMES[action];
  if (!booking.issueId || !outcome) return;
  const issue = await Issue.findById(booking.issueId);
  if (!issue || !issue.revisitBookingId?.equals(booking._id) || !canTransitionIssue(issue, outcome)) return;
  transitionIssue(issue, outcome, { role: ISSUE_SYSTEM, now: new Date() }, `Revisit ${action}`);
  if (outcome === 'revisitFailed') issue.revisitBookingId = undefined;
  await issue.save();
  publish(EVENTS.ISSUE_CHANGED, { issue: issue.toJSON(), action: outcome });
}

let registered = false;

export function registerIssueHandlers() {
  if (registered) return;
  registered = true;
  subscribe(EVENTS.BOOKING_CHANGED, onBookingChanged);
}
