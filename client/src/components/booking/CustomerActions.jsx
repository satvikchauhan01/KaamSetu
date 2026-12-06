import { useEffect, useState } from 'react';
import { CalendarClock, Check, KeyRound, X } from 'lucide-react';
import { bookings } from '../../api/endpoints.js';
import { useAction } from '../../hooks/useAsync.js';
import { dateLabel, unitTime } from '../../lib/format.js';
import { currentLocale } from '../../lib/i18nText.js';
import { Alert, Button } from '../ui.jsx';
import SlotPicker from '../SlotPicker.jsx';
import { ReasonForm } from './parts.jsx';
import { useTranslation } from 'react-i18next';

const OTP_STATUSES = ['ACCEPTED', 'ON_THE_WAY', 'QUOTED', 'IN_PROGRESS'];
const MAX_RESCHEDULES = 3;

function OtpPanel({ booking }) {
  const { t } = useTranslation();
  const [otp, setOtp] = useState(null);
  useEffect(() => {
    let live = true;
    bookings.otp(booking.id).then((o) => live && setOtp(o)).catch(() => live && setOtp(null));
    return () => { live = false; };
  }, [booking.id, booking.status]);
  if (!otp) return null;
  const start = otp.purpose === 'start';
  return (
    <div className="relative overflow-hidden rounded-3xl bg-aurora p-5 text-center text-white shadow-glow">
      <div className="absolute -right-10 -top-10 size-32 rounded-full bg-white/10" aria-hidden />
      <p className="relative inline-flex items-center gap-1.5 text-sm font-semibold text-white/90"><KeyRound className="size-4" aria-hidden /> {start ? t('Start code') : t('Finish code')}</p>
      <div className="relative my-3 flex justify-center gap-2" aria-label={t('Code {{digits}}', { digits: otp.otp.split('').join(' ') })}>
        {otp.otp.split('').map((d, i) => (
          <span key={i} className="grid h-14 w-12 place-items-center rounded-2xl bg-white/15 text-3xl font-extrabold ring-1 ring-white/30">{d}</span>
        ))}
      </div>
      <p className="relative text-xs text-white/85">
        {start ? t('Share it only when the provider is at your door.') : t('Share it only when you are happy that the work is done.')}
      </p>
    </div>
  );
}

export default function CustomerActions({ booking: b, onChange }) {
  const { t } = useTranslation();
  const { busy, error, run } = useAction();
  const [mode, setMode] = useState(null);
  const [slot, setSlot] = useState(null);

  const act = (key, action, body) => run(key, async () => {
    onChange(await bookings.act(b.id, action, body));
    setMode(null);
    setSlot(null);
  });

  const movesLeft = MAX_RESCHEDULES - (b.rescheduleCount ?? 0);
  const canChange = ['PENDING', 'ACCEPTED'].includes(b.status) && movesLeft > 0;
  const canCancel = ['PENDING', 'ACCEPTED', 'ON_THE_WAY'].includes(b.status);
  const quoteOpen = b.status === 'QUOTED' && !b.quote?.decision;

  return (
    <div className="space-y-4">
      {b.status === 'PENDING' && (
        <Alert tone="warning" title={t('Waiting for the provider')}>
          {t('Your slot is held until {{time}}. If they do not answer, it is released and you can book someone else.', { time: new Date(b.holdExpiresAt).toLocaleTimeString(currentLocale(), { hour: 'numeric', minute: '2-digit' }) })}
        </Alert>
      )}
      {OTP_STATUSES.includes(b.status) && <OtpPanel booking={b} />}
      {quoteOpen && (
        <div className="flex flex-wrap gap-2">
          <Button variant="success" icon={Check} loading={busy === 'approve'} onClick={() => act('approve', 'quote/approve')}>{t('Approve quote')}</Button>
          <Button variant="danger" icon={X} loading={busy === 'rejectq'} onClick={() => act('rejectq', 'quote/reject')}>{t('Reject, pay visit only')}</Button>
        </div>
      )}
      {error && <Alert tone="error">{t(error.message)}</Alert>}

      {mode === 'reschedule' && (
        <div className="space-y-4 rounded-2xl border border-line bg-surface-2 p-4">
          <p className="text-sm text-muted">{t('Moving sends the request back to the provider to accept again.')} {movesLeft === 1 ? t('1 move left.') : t('{{n}} moves left.', { n: movesLeft })}</p>
          <SlotPicker serviceId={b.serviceId} value={slot} onChange={setSlot} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={!slot} loading={busy === 'reschedule'} onClick={() => act('reschedule', 'reschedule', slot)}>
              {slot ? t('Move to {{day}}, {{time}}', { day: dateLabel(slot.date), time: unitTime(slot.startUnit) }) : t('Pick a new slot')}
            </Button>
            <Button variant="ghost" onClick={() => setMode(null)}>{t('Go back')}</Button>
          </div>
        </div>
      )}
      {mode === 'cancel' && (
        <ReasonForm label={t('Why are you cancelling?')} confirmText={t('Cancel booking')} busy={busy === 'cancel'}
          onSubmit={(reason) => act('cancel', 'cancel', { reason })} onClose={() => setMode(null)} />
      )}
      {!mode && (canChange || canCancel) && (
        <div className="flex flex-wrap gap-2">
          {canChange && <Button variant="secondary" icon={CalendarClock} onClick={() => setMode('reschedule')}>{t('Reschedule')}</Button>}
          {canCancel && <Button variant="danger" icon={X} onClick={() => setMode('cancel')}>{t('Cancel booking')}</Button>}
        </div>
      )}
    </div>
  );
}
