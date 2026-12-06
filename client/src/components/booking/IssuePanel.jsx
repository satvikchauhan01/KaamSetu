import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flag, ShieldCheck, ShieldOff } from 'lucide-react';
import { issues } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { useSocketEvent } from '../../hooks/useRealtime.jsx';
import { dateLabel, unitTime } from '../../lib/format.js';
import { warrantyEnds } from '../../lib/warranty.js';
import { Alert, Badge, Button, Field, Select, Textarea } from '../ui.jsx';
import SlotPicker from '../SlotPicker.jsx';
import { useTranslation } from 'react-i18next';
import { currentLocale, tk } from '../../lib/i18nText.js';

export const ISSUE_STATUS = { OPEN: ['amber', tk('Open')], REVISIT_BOOKED: ['blue', tk('Revisit booked')], RESOLVED: ['green', tk('Resolved')], REJECTED: ['slate', tk('Closed')] };

function RevisitPicker({ issue, booking, onDone }) {
  const { t } = useTranslation();
  const [slot, setSlot] = useState(null);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface-2 p-4">
      <p className="text-sm font-semibold">{t('Pick a time for the free revisit')}</p>
      <SlotPicker serviceId={booking.serviceId} value={slot} onChange={setSlot} />
      {error && <Alert tone="error">{t(error.message)}</Alert>}
      <Button disabled={!slot} loading={busy === 'revisit'} onClick={() => run('revisit', async () => onDone(await issues.revisit(issue.id, slot)))}>
        {slot ? t('Book free revisit: {{day}}, {{time}}', { day: dateLabel(slot.date), time: unitTime(slot.startUnit) }) : t('Choose a slot')}
      </Button>
    </div>
  );
}

export default function IssuePanel({ booking, role }) {
  const { t } = useTranslation();
  const { data, reload } = useAsync(() => issues.list(), [booking.id]);
  const { busy, error, run } = useAction();
  const [form, setForm] = useState(null);
  useSocketEvent('issue:updated', (e) => { if (e.bookingId === booking.id) reload({ quiet: true }); });

  const mine = (data?.issues ?? []).filter((i) => i.bookingId === booking.id);
  const active = mine.find((i) => ['OPEN', 'REVISIT_BOOKED'].includes(i.status));
  const ends = warrantyEnds(booking);
  const inWarranty = ends && ends > new Date();

  const submit = (e) => {
    e.preventDefault();
    run('raise', async () => {
      await issues.raise({ bookingId: booking.id, type: form.type, description: form.description.trim() });
      setForm(null);
      reload({ quiet: true });
    });
  };

  return (
    <div className="space-y-4">
      {ends && (
        <div className={`flex items-center gap-3 rounded-2xl p-3 text-sm ${inWarranty ? 'bg-success-soft text-success-ink' : 'bg-surface-2 text-muted'}`}>
          {inWarranty ? <ShieldCheck className="size-5 shrink-0" aria-hidden /> : <ShieldOff className="size-5 shrink-0" aria-hidden />}
          <span>{inWarranty ? t('Warranty valid until') : t('Warranty ended on')} <strong>{ends.toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}</strong></span>
        </div>
      )}
      {mine.map((i) => (
        <div key={i.id} className="space-y-2 rounded-2xl border border-line p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{i.type === 'WARRANTY' ? t('Warranty issue') : t('Complaint')}</span>
            <Badge tone={ISSUE_STATUS[i.status][0]} dot>{t(ISSUE_STATUS[i.status][1])}</Badge>
          </div>
          <p className="text-ink-2">{i.description}</p>
          {i.history.at(-1)?.note && <p className="text-xs text-muted">{t('Note:')} {i.history.at(-1).note}</p>}
          {i.revisitBookingId && (
            <Link className="inline-flex items-center gap-1 font-semibold text-primary-ink hover:underline" to={`/bookings/${i.revisitBookingId}`}>
              {t('Open the revisit booking')} <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          {role === 'customer' && i.status === 'OPEN' && i.type === 'WARRANTY' && (
            <RevisitPicker issue={i} booking={booking} onDone={() => reload({ quiet: true })} />
          )}
        </div>
      ))}
      {role === 'customer' && !active && !form && (
        <Button variant="secondary" icon={Flag} onClick={() => setForm({ type: inWarranty ? 'WARRANTY' : 'COMPLAINT', description: '' })}>
          {t('Report a problem')}
        </Button>
      )}
      {form && (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
          <Field label={t('What kind of problem?')}>
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {inWarranty && <option value="WARRANTY">{t('The same problem came back (free revisit)')}</option>}
              <option value="COMPLAINT">{t('A complaint about the service')}</option>
            </Select>
          </Field>
          <Field label={t('Describe it')} hint={t('At least 10 characters.')}>
            <Textarea required minLength={10} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          {error && <Alert tone="error">{t(error.message)}</Alert>}
          <div className="flex gap-2">
            <Button type="submit" loading={busy === 'raise'}>{t('Send')}</Button>
            <Button variant="ghost" onClick={() => setForm(null)}>{t('Go back')}</Button>
          </div>
        </form>
      )}
      {role === 'provider' && mine.length === 0 && <p className="text-sm text-muted">{t('No issues reported for this job.')}</p>}
    </div>
  );
}
