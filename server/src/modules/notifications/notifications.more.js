// Notifications for payments, reviews and issues (Phase 5). Booking and chat
// notices live in notifications.handlers.js. Text is written as msg() templates so
// the client can show it in Hindi too (see notifications.messages.js).
import { ROLES } from '../../config/constants.js';
import { EVENTS, subscribe } from '../../utils/events.js';
import { msg, tpl } from '../../utils/message.js';
import { User } from '../auth/user.model.js';
import { Booking } from '../bookings/booking.model.js';
import { notify } from './notifications.service.js';
import { sendEmail } from './email.adapter.js';

const rs = (paise) => `Rs. ${(paise / 100).toLocaleString('en-IN')}`;
const money = (payment) => ({ amount: rs(payment.amountPaise), amountPaise: payment.amountPaise, invoice: payment.invoiceNo });

async function onPayment({ payment }) {
  const last = payment.history.at(-1);
  const link = `/bookings/${payment.bookingId}`;
  const base = { link, bookingId: payment.bookingId };
  const v = money(payment);
  if (last?.action === 'pay' && payment.amountPaise > 0) {
    const body = payment.method === 'CASH' ? tpl('{{amount}} received in cash ({{invoice}}).') : tpl('{{amount}} received online ({{invoice}}).');
    await notify(payment.providerUserId, { ...base, type: 'payment.paid', title: msg('Payment received'), body: msg(body, v) });
  } else if (last?.action === 'cashRecorded') {
    await notify(payment.customerId, {
      ...base, type: 'payment.cash', title: msg('Please confirm cash payment'),
      body: msg('The provider says you paid {{amount}} in cash. Confirm it if that is right.', v),
    });
  } else if (last?.action === 'cashDenied') {
    await notify(payment.providerUserId, {
      ...base, type: 'payment.cashDenied', title: msg('Cash payment disputed'),
      body: msg('The customer says the {{amount}} cash payment was not made. Our support team will look into it.', v),
    });
  } else if (last?.action === 'fail') {
    await notify(payment.customerId, {
      ...base, type: 'payment.failed', title: msg('Payment failed'),
      body: msg('Your payment did not go through. You can try again or pay in cash.'),
    });
  }
}

async function onReview({ review, booking }) {
  const v = { rating: review.rating, job: booking.service.title, comment: review.comment?.slice(0, 100) };
  await notify(booking.providerUserId, {
    type: 'review',
    title: msg('New review: {{rating}} / 5', v),
    body: msg(review.comment ? tpl('For "{{job}}": "{{comment}}"') : tpl('For "{{job}}"'), v),
    link: `/bookings/${booking._id}`,
    bookingId: booking._id,
  });
}

// [title, customer body, provider body]; the "with note" bodies end with the admin's note.
const ISSUE_TEXT = {
  resolve: [tpl('Issue resolved'), tpl('Our team closed the issue as resolved.'), tpl('About "{{job}}". Our team closed the issue as resolved.')],
  reject: [tpl('Issue closed'), tpl('Our team closed the issue.'), tpl('About "{{job}}". Our team closed the issue.')],
  revisitDone: [tpl('Warranty revisit done'), tpl('The revisit is complete and the issue is resolved.')],
  revisitFailed: [tpl('Revisit not confirmed'), tpl('The revisit did not go ahead. Please choose another time.')],
};
const ISSUE_TEXT_WITH_NOTE = {
  resolve: [tpl('Our team closed the issue as resolved: {{note}}'), tpl('About "{{job}}". Our team closed the issue as resolved: {{note}}')],
  reject: [tpl('Our team closed the issue: {{note}}'), tpl('About "{{job}}". Our team closed the issue: {{note}}')],
};

async function onIssue({ issue, action }) {
  const booking = await Booking.findById(issue.bookingId).select('service.title').lean();
  const v = { job: booking?.service.title ?? 'your job', description: issue.description.slice(0, 140) };
  const link = `/bookings/${issue.bookingId}`;
  const base = { link, bookingId: issue.bookingId };
  if (action === 'raise') {
    const title = msg(issue.type === 'WARRANTY' ? tpl('Warranty issue raised') : tpl('Complaint raised'));
    const body = msg('About "{{job}}": {{description}}', v);
    await notify(issue.providerUserId, { ...base, type: 'issue.raise', title, body });
    const admins = await User.find({ role: ROLES.ADMIN, active: true }).select('_id email').lean();
    for (const a of admins) {
      await notify(a._id, { type: 'issue.raise', title, body, link: '/admin/issues' });
      await sendEmail({ to: a.email, subject: `KaamSetu: ${title.text}`, text: body.text });
    }
    return;
  }
  const text = ISSUE_TEXT[action];
  if (!text) return;
  const note = issue.history.at(-1)?.note;
  const [toCustomer, toProvider] = note && ISSUE_TEXT_WITH_NOTE[action] ? ISSUE_TEXT_WITH_NOTE[action] : text.slice(1);
  const nv = { ...v, note };
  await notify(issue.customerId, { ...base, type: `issue.${action}`, title: msg(text[0]), body: msg(toCustomer, nv) });
  if (toProvider) {
    await notify(issue.providerUserId, { ...base, type: `issue.${action}`, title: msg(text[0]), body: msg(toProvider, nv) });
  }
}

export function registerMoreNotificationHandlers() {
  subscribe(EVENTS.PAYMENT_CHANGED, onPayment);
  subscribe(EVENTS.REVIEW_CREATED, onReview);
  subscribe(EVENTS.ISSUE_CHANGED, onIssue);
}
