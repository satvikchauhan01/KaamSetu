import { UNPAID_REMINDER_HOURS } from '../../config/constants.js';
import { Payment } from './payment.model.js';
import { PAYMENT_STATUS } from './payment.state.js';
import { notify } from '../notifications/notifications.service.js';
import { msg } from '../../utils/message.js';

const rs = (paise) => `Rs. ${(paise / 100).toLocaleString('en-IN')}`;

// One reminder per unpaid job, a day after it was completed (EC-24). The
// conditional update makes sure two server instances never both send it.
export async function remindUnpaid(now = new Date()) {
  const cutoff = new Date(now.getTime() - UNPAID_REMINDER_HOURS * 60 * 60 * 1000);
  const due = await Payment.find({
    status: { $in: [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED] },
    amountPaise: { $gt: 0 },
    reminderSentAt: { $exists: false },
    createdAt: { $lte: cutoff },
  }).limit(100).lean();
  let sent = 0;
  for (const p of due) {
    const claimed = await Payment.updateOne({ _id: p._id, reminderSentAt: { $exists: false } }, { $set: { reminderSentAt: now } });
    if (!claimed.modifiedCount) continue;
    await notify(p.customerId, {
      type: 'payment.reminder',
      title: msg('Payment pending'),
      body: msg('{{amount}} is still due for a completed job ({{invoice}}). Pay online or in cash.', { amount: rs(p.amountPaise), amountPaise: p.amountPaise, invoice: p.invoiceNo }),
      link: `/bookings/${p.bookingId}`,
      bookingId: p.bookingId,
    });
    sent++;
  }
  return sent;
}
