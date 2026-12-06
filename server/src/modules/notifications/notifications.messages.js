import { dateText, unitLabel } from '../../utils/time.js';
import { msg, tpl } from '../../utils/message.js';

const rupees = (paise) => `Rs. ${(paise / 100).toLocaleString('en-IN')}`;

// Who hears about each booking action, and what they are told. `email: true`
// marks the few events important enough to also send by e-mail.
// Text never includes masked details (address, phone), see R6.4.
//
// Every line is a msg() template, so the client can show it in Hindi as well;
// client/src/i18n/hi.test.js checks that each template here has a Hindi entry.
// The values `date`, `unit` and `amountPaise` let the client format {{when}} and
// {{amount}} in the reader's language.
export function bookingNotices({ booking: b, action, actor }, { customer, provider }) {
  const v = {
    job: b.service.title,
    when: `${dateText(b.date)} at ${unitLabel(b.startUnit)}`,
    date: b.date,
    unit: b.startUnit,
    customer: customer?.name,
    provider: provider?.name,
  };
  const reason = b.cancel?.reason;
  const notice = (user) => (title, body, { email = false, extra = {} } = {}) => (
    { user, title: msg(title, v), body: msg(body, { ...v, ...extra }), email }
  );
  const toCustomer = notice(customer);
  const toProvider = notice(provider);
  const mail = { email: true };
  const withReason = { email: true, extra: { reason } };

  switch (action) {
    case 'create':
      return [toProvider(tpl('New booking request'), tpl('{{customer}} wants "{{job}}" on {{when}}. Accept within 15 minutes.'), mail)];
    case 'accept':
      return [toCustomer(tpl('Booking confirmed'), tpl('{{provider}} will come for "{{job}}" on {{when}}.'), mail)];
    case 'reject':
      return [toCustomer(tpl('Booking declined'), tpl('{{provider}} cannot take "{{job}}" on {{when}}. Please choose another provider.'), mail)];
    case 'expire':
      return [
        toCustomer(tpl('Request expired'), tpl('{{provider}} did not respond in time, so your slot for "{{job}}" was released.'), mail),
        toProvider(tpl('Request missed'), tpl('A request for "{{job}}" on {{when}} expired before you answered.')),
      ];
    case 'cancel':
      if (actor.role === 'customer') {
        return [toProvider(tpl('Booking cancelled'), reason
          ? tpl('{{customer}} cancelled "{{job}}" on {{when}}. Reason: {{reason}}')
          : tpl('{{customer}} cancelled "{{job}}" on {{when}}.'), withReason)];
      }
      return [toCustomer(tpl('Booking cancelled'), reason
        ? tpl('{{provider}} cancelled "{{job}}" on {{when}}. Reason: {{reason}}')
        : tpl('{{provider}} cancelled "{{job}}" on {{when}}.'), withReason)];
    case 'reschedule':
      return [toProvider(tpl('Booking moved'), tpl('{{customer}} moved "{{job}}" to {{when}}. Please accept it again.'), mail)];
    case 'depart':
      return [toCustomer(tpl('Provider is on the way'), tpl('{{provider}} has left for your "{{job}}" job.'))];
    case 'sendQuote':
      return [toCustomer(tpl('Quote received'), tpl('{{provider}} quoted {{amount}} for "{{job}}". Approve it to start the work.'), {
        email: true, extra: { amount: rupees(b.quote.totalPaise), amountPaise: b.quote.totalPaise },
      })];
    case 'approveQuote':
      return [toProvider(tpl('Quote approved'), tpl('{{customer}} approved your quote. Ask for the start OTP.'))];
    case 'rejectQuote':
      return [toProvider(tpl('Quote rejected'), tpl('{{customer}} rejected the quote. Only the visit charge applies.'))];
    case 'start':
      return [toCustomer(tpl('Work started'), tpl('{{provider}} has started "{{job}}".'))];
    case 'complete':
      return [toCustomer(tpl('Job completed'), b.service.warrantyDays
        ? tpl('"{{job}}" is done. Covered by a {{days}}-day warranty.')
        : tpl('"{{job}}" is done.'), { extra: { days: b.service.warrantyDays } })];
    case 'noShow':
      return [
        toCustomer(tpl('Provider did not arrive'), tpl('{{provider}} did not start "{{job}}" on {{when}}, so the booking was closed. You will not be charged.'), mail),
        toProvider(tpl('Booking closed: no-show'), tpl('You did not start "{{job}}" on {{when}}. Missed jobs lower your ranking.'), mail),
      ];
    case 'systemCancel': {
      const body = reason ? tpl('"{{job}}" on {{when}} was cancelled by KaamSetu. {{reason}}') : tpl('"{{job}}" on {{when}} was cancelled by KaamSetu.');
      return [toCustomer(tpl('Booking cancelled'), body, withReason), toProvider(tpl('Booking cancelled'), body, withReason)];
    }
    case 'adminCancel': {
      const body = reason
        ? tpl('"{{job}}" on {{when}} was cancelled by our support team. Reason: {{reason}}')
        : tpl('"{{job}}" on {{when}} was cancelled by our support team.');
      return [toCustomer(tpl('Booking cancelled by support'), body, withReason), toProvider(tpl('Booking cancelled by support'), body, withReason)];
    }
    case 'adminComplete':
      return [
        toCustomer(tpl('Job closed by support'), tpl('Our support team marked "{{job}}" as completed.'), mail),
        toProvider(tpl('Job closed by support'), tpl('Our support team marked "{{job}}" as completed.'), mail),
      ];
    default:
      return [];
  }
}
