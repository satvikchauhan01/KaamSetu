import { ISSUE_TYPES } from '../../config/constants.js';
import { EVENTS, publish } from '../../utils/events.js';
import { Issue } from '../issues/issue.model.js';
import { setInitialIssueStatus } from '../issues/issue.state.js';

// Opens a complaint for the admins when a customer disputes recorded cash
// (EC-23). If the booking already has an open issue, that one is used instead.
export async function openCashComplaint(booking, now) {
  const issue = new Issue({
    bookingId: booking._id,
    customerId: booking.customerId,
    providerUserId: booking.providerUserId,
    type: ISSUE_TYPES.COMPLAINT,
    description: 'Payment dispute: the provider recorded a cash payment, but the customer says no cash was paid.',
  });
  setInitialIssueStatus(issue, { role: 'customer', now });
  try {
    await issue.save();
  } catch (err) {
    if (err?.code === 11000) return null; // an open issue already exists for this booking
    throw err;
  }
  publish(EVENTS.ISSUE_CHANGED, { issue: issue.toJSON(), action: 'raise' });
  return issue;
}
