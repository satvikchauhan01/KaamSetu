import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck2, Lock, Zap } from 'lucide-react';
import { bookings } from '../api/endpoints.js';
import { dateLabel, unitTime } from '../lib/format.js';
import { Alert, Button, Checkbox, Field, Input, Textarea } from './ui.jsx';
import MapPicker from './LazyMapPicker.jsx';
import { useTranslation } from 'react-i18next';

const EMPTY = { line1: '', landmark: '', locality: '', city: '', pincode: '' };

// Address and confirmation for a chosen slot. On 409 SLOT_TAKEN it offers the
// next free slot the server suggested instead of a dead end (EC-03).
export default function BookingForm({ service, slot, location, onSlotChange }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [address, setAddress] = useState(EMPTY);
  const [point, setPoint] = useState(location);
  const [notes, setNotes] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setAddress({ ...address, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return; // a double tap must not send two bookings
    setBusy(true);
    setError(null);
    try {
      const body = {
        serviceId: service.id, ...slot, notes: notes.trim() || undefined, urgent,
        address: {
          line1: address.line1.trim(), locality: address.locality.trim(), city: address.city.trim(), pincode: address.pincode.trim(),
          landmark: address.landmark.trim() || undefined, location: { lat: point.lat, lng: point.lng },
        },
      };
      const booking = await bookings.create(body);
      navigate(`/bookings/${booking.id}`, { state: { justBooked: true } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const next = error?.code === 'SLOT_TAKEN' ? error.details?.nextFreeSlot : null;

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-ink">
        <CalendarCheck2 className="size-5 shrink-0" aria-hidden />
        <p><strong>{service.title}</strong> · {t('{{day}} at {{time}}', { day: dateLabel(slot.date), time: unitTime(slot.startUnit) })}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('House / flat and street')} className="sm:col-span-2">
          <Input required minLength={3} maxLength={120} autoComplete="address-line1" value={address.line1} onChange={set('line1')} placeholder={t('Flat 12B, Green View Apartments')} />
        </Field>
        <Field label={t('Locality')}>
          <Input required minLength={2} maxLength={80} autoComplete="address-level3" value={address.locality} onChange={set('locality')} />
        </Field>
        <Field label={t('Landmark')} optional>
          <Input maxLength={80} value={address.landmark} onChange={set('landmark')} placeholder={t('Near the temple')} />
        </Field>
        <Field label={t('City')}>
          <Input required minLength={2} maxLength={60} autoComplete="address-level2" value={address.city} onChange={set('city')} />
        </Field>
        <Field label={t('Pincode')}>
          <Input required pattern="[1-9]\d{5}" title={t('A 6-digit Indian pincode')} inputMode="numeric" maxLength={6} autoComplete="postal-code" value={address.pincode} onChange={(e) => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, '') })} />
        </Field>
      </div>
      <Field label={t('Exact spot')} hint={t('Drag or tap to place the pin on your door.')}>
        <MapPicker value={point} onChange={setPoint} height={220} />
      </Field>
      <Field label={t('Notes for the provider')} optional>
        <Textarea maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('For example: the fan makes a noise and stops after a minute')} />
      </Field>
      <Checkbox
        checked={urgent} onChange={(e) => setUrgent(e.target.checked)}
        label={<span className="inline-flex items-center gap-1"><Zap className="size-4 text-accent" aria-hidden /> {t('This is urgent')}</span>}
        description={t('The provider sees an urgent tag on your request.')}
      />
      {error && (
        <Alert tone="error" title={t(error.message)}>
          {next && (
            <button type="button" className="font-semibold underline" onClick={() => { setError(null); onSlotChange({ date: next.date, startUnit: next.startUnit }); }}>
              {t('Take the next free slot instead: {{day}} at {{time}}', { day: dateLabel(next.date), time: unitTime(next.startUnit) })}
            </button>
          )}
          {error.code === 'SLOT_TAKEN' && !next && <span>{t('Nothing else is free soon with this provider. Try another day or provider.')}</span>}
          {error.code === 'VALIDATION_ERROR' && <span>{t('Please check the address fields.')}</span>}
        </Alert>
      )}
      <div className="space-y-2">
        <Button type="submit" size="lg" variant="gradient" block loading={busy} disabled={!point}>{t('Request this booking')}</Button>
        {!point && <p className="text-center text-xs text-warning-ink">{t('Place the pin on the map to continue.')}</p>}
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
          <Lock className="size-3.5" aria-hidden /> {t('Your phone and full address are shared only after the provider accepts. Nothing is charged now.')}
        </p>
      </div>
    </form>
  );
}
