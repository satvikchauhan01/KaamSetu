import { useEffect } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  Clock3, ExternalLink, FileText, Flag, History, IndianRupee, MapPin, MessagesSquare, Phone, ReceiptText, ShieldCheck, Sparkles, Star, Zap,
} from 'lucide-react';
import { bookings } from '../api/endpoints.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useBookingRoom, useRealtime, useSocketEvent } from '../hooks/useRealtime.jsx';
import ChatPanel from '../components/ChatPanel.jsx';
import { CategoryIcon } from '../components/brand.jsx';
import { Alert, Avatar, Card, CardTitle, ErrorText, KeyValue, PageHeader, Skeleton } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Stepper from '../components/booking/Stepper.jsx';
import CustomerActions from '../components/booking/CustomerActions.jsx';
import ProviderActions from '../components/booking/ProviderActions.jsx';
import { QuoteView } from '../components/booking/parts.jsx';
import PaymentPanel from '../components/booking/PaymentPanel.jsx';
import ReviewPanel from '../components/booking/ReviewPanel.jsx';
import IssuePanel from '../components/booking/IssuePanel.jsx';
import { ENDED, nextStepHint } from '../lib/bookingSteps.js';
import { categoryLabel, dateLabel, durationLabel, priceLabel, statusLabel, unitTime } from '../lib/format.js';
import { useTranslation } from 'react-i18next';
import { currentLocale, tk } from '../lib/i18nText.js';

const FALLBACK_POLL_MS = 15000; // only while the live connection is down
const ENDED_TEXT = {
  REJECTED: tk('The provider declined this request.'),
  EXPIRED: tk('The provider did not answer in time, so the slot was released.'),
  CANCELLED: tk('This booking was cancelled.'),
};
const CANCELLED_BY = { customer: tk('By the customer'), provider: tk('By the provider'), admin: tk('By the admin'), system: tk('By the system') };
const EVENT_LABEL = { approveQuote: tk('Quote approved') };

function Person({ title, person, masked }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3">
      <Avatar name={person.name} />
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
        <p className="truncate font-bold text-ink">{person.name}</p>
        {person.phone
          ? <a href={`tel:+91${person.phone}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-ink hover:underline"><Phone className="size-3.5" aria-hidden />+91 {person.phone}</a>
          : <p className="text-xs text-muted">{masked}</p>}
      </div>
    </div>
  );
}

export default function BookingDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const here = useLocation();
  const { user } = useAuth();
  const { data: b, error, loading, reload, setData } = useAsync(() => bookings.get(id), [id]);

  const { connected } = useRealtime();
  useBookingRoom(id);
  useSocketEvent('booking:updated', (e) => { if (e.id === id) reload({ quiet: true }); });

  useEffect(() => {
    if (connected) return undefined;
    const timer = setInterval(() => reload({ quiet: true }), FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [reload, connected]);

  if (loading && !b) return <div className="space-y-4"><Skeleton className="h-28 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>;
  if (error && !b) return <ErrorText error={error.status === 404 ? { message: t('We could not find this booking.') } : error} onRetry={error.status === 404 ? undefined : reload} />;

  const role = user.role;
  const a = b.address;
  const hint = nextStepHint(b, role);
  const ended = ENDED.includes(b.status);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: role === 'admin' ? '/admin/bookings' : '/bookings', label: role === 'provider' ? t('All jobs') : t('All bookings') }}
        eyebrow={`${categoryLabel(b.service.category)}${b.revisitOf ? ` · ${t('Free warranty revisit')}` : ''}`}
        title={(
          <span className="flex items-center gap-3">
            <CategoryIcon category={b.service.category} /> {b.service.title}
          </span>
        )}
        subtitle={t('{{day}}, {{from}} to {{to}}', { day: dateLabel(b.date), from: unitTime(b.startUnit), to: unitTime(b.startUnit + b.workUnits) })}
        action={<><StatusBadge status={b.status} />{b.urgent && <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink"><Zap className="size-3.5" aria-hidden />{t('Urgent')}</span>}</>}
      />

      {here.state?.justBooked && b.status === 'PENDING' && (
        <Alert tone="success" title={t('Request sent')}>{t('The provider has been told. You will see the answer here and in your notifications.')}</Alert>
      )}

      <Card className="overflow-x-auto">
        <Stepper booking={b} />
        {hint && <p className="mt-5 flex items-start gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary-ink"><Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />{hint}</p>}
        {ended && (
          <Alert tone="error" className="mt-5" title={statusLabel(b.status)}>
            {t(ENDED_TEXT[b.status])}
            {b.cancel && <span className="mt-1 block">{CANCELLED_BY[b.cancel.by] ? t(CANCELLED_BY[b.cancel.by]) : b.cancel.by}{b.cancel.late ? ` ${t('(less than 2 hours before the job)')}` : ''}: “{b.cancel.reason}”</span>}
          </Alert>
        )}
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {role !== 'admin' && !ended && b.status !== 'COMPLETED' && (
            <Card className="border-primary/30">
              <CardTitle icon={Sparkles} title={t('What to do now')} />
              {role === 'provider' && <ProviderActions booking={b} onChange={setData} />}
              {role === 'customer' && <CustomerActions booking={b} onChange={setData} />}
            </Card>
          )}

          <Card>
            <CardTitle icon={FileText} title={t('Booking details')} />
            <div className="grid gap-5 sm:grid-cols-2">
              {/* Each side sees the other; phones appear once the booking is accepted (R6.4). */}
              {role !== 'provider' && <Person title={t('Provider')} person={b.provider} masked={t('Phone is shared after they accept')} />}
              {role !== 'customer' && <Person title={t('Customer')} person={b.customer} masked={t('Phone is shared after you accept')} />}
              <KeyValue label={t('Address')} className="sm:col-span-2">
                <p className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span>{a.line1 ? `${a.line1}, ${a.landmark ? `${a.landmark}, ` : ''}` : ''}{a.locality}, {a.city}{a.pincode ? ` ${a.pincode}` : ''}</span>
                </p>
                {!a.line1 && <p className="mt-1 text-xs text-muted">{t('The full address is shared after you accept.')}</p>}
                {a.location && (
                  <a className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline" target="_blank" rel="noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${a.location.lat}&mlon=${a.location.lng}#map=17/${a.location.lat}/${a.location.lng}`}>
                    {t('Open in map')} <ExternalLink className="size-3" aria-hidden />
                  </a>
                )}
              </KeyValue>
              <KeyValue label={t('Price')}><span className="inline-flex items-center gap-1.5 font-semibold"><IndianRupee className="size-4 text-muted" aria-hidden />{priceLabel(b.service)}</span></KeyValue>
              <KeyValue label={t('Time needed')}><span className="inline-flex items-center gap-1.5"><Clock3 className="size-4 text-muted" aria-hidden />{durationLabel(b.service.durationMinutes)}</span></KeyValue>
              {b.service.warrantyDays > 0 && (
                <KeyValue label={t('Warranty')}><span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-success" aria-hidden />{t('{{n}} days after completion', { n: b.service.warrantyDays })}</span></KeyValue>
              )}
              {b.notes && <KeyValue label={t('Notes')} className="sm:col-span-2"><p className="rounded-2xl bg-surface-2 p-3 italic text-ink-2">“{b.notes}”</p></KeyValue>}
            </div>
          </Card>

          {b.quote && <Card><CardTitle icon={ReceiptText} title={t('Quote')} /><QuoteView quote={b.quote} role={role} /></Card>}

          <Card>
            <CardTitle icon={MessagesSquare} title={t('Chat')} subtitle={role === 'admin' ? 'Read only' : t('With {{name}}', { name: role === 'provider' ? b.customer.name : b.provider.name })} />
            <ChatPanel bookingId={b.id} readOnly={role === 'admin'} />
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          {b.status === 'COMPLETED' && (
            <>
              <Card><CardTitle icon={ReceiptText} title={t('Payment')} /><PaymentPanel booking={b} role={role} /></Card>
              {!b.revisitOf && <Card><CardTitle icon={Star} title={t('Review')} /><ReviewPanel booking={b} role={role} /></Card>}
              {role !== 'admin' && <Card><CardTitle icon={Flag} title={t('Problems after the job')} /><IssuePanel booking={b} role={role} /></Card>}
            </>
          )}
          <Card>
            <CardTitle icon={History} title={t('Timeline')} />
            <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-0.5 before:bg-line">
              {[...b.history].reverse().map((h, i) => (
                <li key={i} className="relative pl-7 text-sm">
                  <span className={`absolute left-0 top-1 size-4 rounded-full border-4 border-surface ${i === 0 ? 'bg-primary' : 'bg-line-strong'}`} aria-hidden />
                  <p className="font-semibold text-ink">{h.action && EVENT_LABEL[h.action] ? t(EVENT_LABEL[h.action]) : statusLabel(h.status)}</p>
                  <p className="text-xs text-muted">
                    {new Date(h.at).toLocaleString(currentLocale(), { dateStyle: 'medium', timeStyle: 'short' })}
                    {h.note ? ` · ${h.note}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
