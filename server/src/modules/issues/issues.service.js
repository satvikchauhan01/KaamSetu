import { COMPLAINT_WINDOW_DAYS, ISSUE_TYPES, PRICING_MODELS, ROLES, SLOT_MINUTES } from '../../config/constants.js';
import { AppError, conflict, notFound } from '../../utils/errors.js';
import { EVENTS, publish } from '../../utils/events.js';
import { inTransaction } from '../../utils/mongo.js';
import { Issue } from './issue.model.js';
import { assertIssueTransition, setInitialIssueStatus, transitionIssue } from './issue.state.js';
import { Booking } from '../bookings/booking.model.js';
import { BOOKING_STATUS } from '../bookings/booking.state.js';
import { completedAt, loadBookingFor, reserveBooking, revisitContext } from '../bookings/bookings.service.js';
import { User } from '../auth/user.model.js';
import { recordAudit } from '../admin/audit.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const announce = (issue, action) => publish(EVENTS.ISSUE_CHANGED, { issue: issue.toJSON(), action });

function checkWindow(booking, type, now) {
  const ended = new Date(completedAt(booking)).getTime();
  if (type === ISSUE_TYPES.WARRANTY) {
    const days = booking.service.warrantyDays;
    if (booking.revisitOf || !days) throw conflict('NO_WARRANTY', 'This job has no warranty. You can raise a complaint instead.');
    if (now.getTime() - ended > days * DAY_MS) throw conflict('WARRANTY_EXPIRED', `The ${days}-day warranty for this job has ended`);
  } else if (now.getTime() - ended > COMPLAINT_WINDOW_DAYS * DAY_MS) {
    throw conflict('COMPLAINT_WINDOW_CLOSED', `Complaints can be raised within ${COMPLAINT_WINDOW_DAYS} days of the job`);
  }
}

export async function raiseIssue(user, { bookingId, type, description }, now) {
  if (user.role !== ROLES.CUSTOMER) throw new AppError(403, 'FORBIDDEN', 'Only the customer can raise an issue');
  const booking = await loadBookingFor(user, bookingId);
  if (booking.status !== BOOKING_STATUS.COMPLETED) throw conflict('NOT_COMPLETED', 'Issues can be raised after the job is completed');
  checkWindow(booking, type, now);
  const issue = new Issue({ bookingId: booking._id, customerId: booking.customerId, providerUserId: booking.providerUserId, type, description });
  setInitialIssueStatus(issue, { ...user, now });
  try {
    await issue.save();
  } catch (err) {
    if (err?.code === 11000) throw conflict('ISSUE_ALREADY_OPEN', 'There is already an open issue for this booking');
    throw err;
  }
  announce(issue, 'raise');
  return issue.toJSON();
}

async function loadIssueFor(user, issueId, session) {
  const issue = await Issue.findById(issueId).session(session ?? null);
  const own = issue && (
    user.role === ROLES.ADMIN
    || (user.role === ROLES.CUSTOMER && issue.customerId.equals(user.id))
    || (user.role === ROLES.PROVIDER && issue.providerUserId.equals(user.id))
  );
  if (!own) throw notFound('Issue');
  return issue;
}

// A free revisit with the same provider, at the same address, for the same
// amount of time. The booking and the issue change in one transaction.
export async function bookRevisit(user, issueId, { date, startUnit }, now) {
  const issue = await loadIssueFor(user, issueId);
  // Checked before reserving, and again inside the transaction against fresh data.
  assertIssueTransition(issue, 'bookRevisit', user);
  const original = await Booking.findById(issue.bookingId);
  const ctx = await revisitContext(original);
  const s = original.toObject().service;
  const revisit = await reserveBooking(user, {
    ctx,
    serviceId: original.serviceId,
    service: {
      ...s, title: `Warranty revisit: ${s.title}`, pricingModel: PRICING_MODELS.FIXED,
      pricePaise: 0, visitChargePaise: 0, warrantyDays: 0, durationMinutes: original.workUnits * SLOT_MINUTES,
    },
    date,
    startUnit,
    address: original.toObject().address,
    notes: `Warranty revisit: ${issue.description}`.slice(0, 300),
    urgent: false,
    revisitOf: original._id,
    issueId: issue._id,
    onReserved: async (booking, session) => {
      const fresh = await Issue.findById(issue._id).session(session);
      transitionIssue(fresh, 'bookRevisit', { ...user, now });
      fresh.revisitBookingId = booking._id;
      await fresh.save({ session });
    },
  }, now);
  const updated = await Issue.findById(issue._id);
  announce(updated, 'bookRevisit');
  return { issue: updated.toJSON(), revisitBookingId: String(revisit._id) };
}

export async function listIssues(user, { status, limit = 50 }) {
  const owner = {
    [ROLES.CUSTOMER]: { customerId: user.id },
    [ROLES.PROVIDER]: { providerUserId: user.id },
  }[user.role] ?? {};
  const issues = await Issue.find({ ...owner, ...(status && { status }) }).sort({ createdAt: -1 }).limit(limit);
  const bookings = await Booking.find({ _id: { $in: issues.map((i) => i.bookingId) } }).select('service.title date').lean();
  const people = await User.find({ _id: { $in: issues.flatMap((i) => [i.customerId, i.providerUserId]) } }).select('name').lean();
  const nameOf = (id) => people.find((p) => p._id.equals(id))?.name;
  return issues.map((i) => {
    const b = bookings.find((x) => x._id.equals(i.bookingId));
    return { ...i.toJSON(), job: b?.service.title, jobDate: b?.date, customerName: nameOf(i.customerId), providerName: nameOf(i.providerUserId) };
  });
}

export async function getIssue(user, issueId) {
  return (await loadIssueFor(user, issueId)).toJSON();
}

// Admin decisions are written to the audit log in the same transaction (R6.10).
export async function decideIssue(admin, issueId, action, note, now) {
  const issue = await inTransaction(async (session) => {
    const i = await loadIssueFor(admin, issueId, session);
    const from = i.status;
    transitionIssue(i, action, { ...admin, now }, note);
    await i.save({ session });
    await recordAudit({
      actor: admin, action: `issue.${action}`, targetType: 'Issue', targetId: i._id, meta: { from, to: i.status, note },
    }, session);
    return i;
  });
  announce(issue, action);
  return issue.toJSON();
}
