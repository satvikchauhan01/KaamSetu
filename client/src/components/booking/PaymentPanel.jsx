import { useState } from 'react';
import { Banknote, CreditCard, Download, FlaskConical, ShieldAlert } from 'lucide-react';
import { payments } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { useSocketEvent } from '../../hooks/useRealtime.jsx';
import { openRazorpay } from '../../lib/razorpay.js';
import { rupees } from '../../lib/format.js';
import { Alert, Badge, Button, Skeleton } from '../ui.jsx';
import { useTranslation } from 'react-i18next';
import { currentLocale, tk } from '../../lib/i18nText.js';

const STATUS_TONE = { PAID: 'green', UNPAID: 'amber', FAILED: 'red' };
const STATUS_TEXT = { PAID: tk('Paid'), UNPAID: tk('Unpaid'), FAILED: tk('Payment failed') };
const PAID_ON = { ONLINE: tk('Paid online on {{date}}.'), CASH: tk('Paid in cash on {{date}}.') };

// The built-in test gateway, clearly labelled so nobody mistakes it for a real payment.
function TestCheckout({ amount, onResult, busy }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 rounded-2xl border-2 border-dashed border-warning/50 bg-warning-soft p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-warning-ink"><FlaskConical className="size-4" aria-hidden /> {t('Test checkout: no real money moves')}</p>
      <p className="text-xs text-warning-ink/90">{t('The server is using the mock gateway. Choose what the bank should answer.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="success" loading={busy === 'success'} onClick={() => onResult('success')}>{t('Pay {{amount}} (test)', { amount: rupees(amount) })}</Button>
        <Button variant="danger" loading={busy === 'failure'} onClick={() => onResult('failure')}>{t('Decline (test)')}</Button>
      </div>
    </div>
  );
}

export default function PaymentPanel({ booking, role }) {
  const { t } = useTranslation();
  const { data: p, error, setData, reload } = useAsync(() => payments.get(booking.id), [booking.id]);
  const { busy, error: actError, run } = useAction();
  const [order, setOrder] = useState(null);
  const [denying, setDenying] = useState(false);
  useSocketEvent('payment:updated', (e) => { if (e.bookingId === booking.id) reload({ quiet: true }); });

  if (error) return <Alert tone="error">{t(error.message)}</Alert>;
  if (!p) return <Skeleton className="h-40" />;
  const open = p.status !== 'PAID';

  const startOnline = () => run('order', async () => {
    const o = await payments.order(booking.id);
    if (o.provider === 'razorpay') {
      const result = await openRazorpay(o);
      setData(await payments.verify(booking.id, result));
    } else {
      setOrder(o);
    }
  });

  const mockResult = (outcome) => run(outcome, async () => {
    const res = await payments.mockCheckout(booking.id, order.orderId, outcome);
    setOrder(null);
    if (res.failed) reload({ quiet: true });
    else setData(await payments.verify(booking.id, res));
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">{p.invoiceNo}</span>
        <Badge tone={STATUS_TONE[p.status]} dot>{p.status === 'PAID' && p.method === 'NONE' ? t('Nothing to pay') : t(STATUS_TEXT[p.status])}</Badge>
      </div>
      <div className="rounded-2xl bg-surface-2 p-4">
        <ul className="space-y-2 text-sm">
          {p.lineItems.map((l, i) => (
            <li key={i} className="flex justify-between gap-2"><span className="text-ink-2">{l.label}</span><span className="font-medium">{rupees(l.amountPaise)}</span></li>
          ))}
        </ul>
        <p className="mt-3 flex items-baseline justify-between border-t border-line pt-3"><span className="font-semibold">{t('Total')}</span><span className="text-2xl font-extrabold">{rupees(p.amountPaise)}</span></p>
      </div>
      {p.status === 'PAID' && p.method !== 'NONE' && (
        <Alert tone="success">{t(PAID_ON[p.method], { date: new Date(p.paidAt).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}</Alert>
      )}
      {p.status === 'FAILED' && <Alert tone="warning">{t('The last payment did not go through. You can try again or pay in cash.')}</Alert>}

      {open && role === 'customer' && (
        <div className="space-y-2">
          {order ? <TestCheckout amount={p.amountPaise} onResult={mockResult} busy={busy} /> : (
            <Button variant="gradient" size="lg" block icon={CreditCard} loading={busy === 'order'} onClick={startOnline}>{t('Pay {{amount}} online', { amount: rupees(p.amountPaise) })}</Button>
          )}
          {p.cashRecorded && !denying && (
            <div className="space-y-2 rounded-2xl border border-line p-3">
              <p className="text-sm text-ink-2">{t('The provider says you paid {{amount}} in cash.', { amount: rupees(p.amountPaise) })}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Banknote} loading={busy === 'confirm'}
                  onClick={() => run('confirm', async () => setData(await payments.confirmCash(booking.id)))}>{t('Yes, I paid in cash')}</Button>
                <Button variant="ghost" className="text-danger-ink" onClick={() => setDenying(true)}>{t('No, I did not')}</Button>
              </div>
            </div>
          )}
          {denying && (
            <Alert tone="warning" title={t('Tell us the cash was not paid?')} action={(
              <div className="flex flex-col gap-1">
                <Button size="sm" variant="danger-solid" loading={busy === 'deny'}
                  onClick={() => run('deny', async () => { setData(await payments.denyCash(booking.id)); setDenying(false); })}>{t('Yes, report it')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setDenying(false)}>{t('Back')}</Button>
              </div>
            )}>
              {t('The cash record is cleared and our team opens a complaint to sort it out with the provider.')}
            </Alert>
          )}
        </div>
      )}
      {open && role === 'provider' && (p.cashRecorded
        ? <p className="flex items-center gap-2 text-sm text-muted"><ShieldAlert className="size-4" aria-hidden /> {t('Cash recorded. Waiting for the customer to confirm.')}</p>
        : <Button variant="secondary" block icon={Banknote} loading={busy === 'cash'}
            onClick={() => run('cash', async () => setData(await payments.recordCash(booking.id)))}>{t('I received {{amount}} in cash', { amount: rupees(p.amountPaise) })}</Button>)}
      {actError && <Alert tone="error">{t(actError.message)}</Alert>}
      <a href={payments.invoiceUrl(booking.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-ink hover:underline">
        <Download className="size-4" aria-hidden /> {t('Download invoice (PDF)')}
      </a>
    </div>
  );
}
