import { useState } from 'react';
import { Check, Navigation, X } from 'lucide-react';
import { bookings } from '../../api/endpoints.js';
import { useAction } from '../../hooks/useAsync.js';
import { indiaToday } from '../../lib/format.js';
import { Alert, Button } from '../ui.jsx';
import { OtpEntry, QuoteForm, ReasonForm } from './parts.jsx';
import { useTranslation } from 'react-i18next';

export default function ProviderActions({ booking: b, onChange }) {
  const { t } = useTranslation();
  const { busy, error, run } = useAction();
  const [mode, setMode] = useState(null);

  const act = (key, action, body) => run(key, async () => {
    onChange(await bookings.act(b.id, action, body));
    setMode(null);
  });

  const inspection = b.service.pricingModel === 'INSPECTION';
  const isToday = b.date === indiaToday();
  const canCancel = ['ACCEPTED', 'ON_THE_WAY'].includes(b.status);
  const readyToStart = (b.status === 'ON_THE_WAY' && !inspection) || (b.status === 'QUOTED' && b.quote?.decision === 'APPROVED');

  return (
    <div className="space-y-4">
      {b.status === 'PENDING' && mode !== 'reject' && (
        <div className="flex flex-wrap gap-2">
          <Button variant="success" size="lg" icon={Check} loading={busy === 'accept'} onClick={() => act('accept', 'accept')}>{t('Accept request')}</Button>
          <Button variant="danger" size="lg" icon={X} onClick={() => setMode('reject')}>{t('Decline')}</Button>
        </div>
      )}
      {mode === 'reject' && (
        <ReasonForm label={t('Reason (optional, shown to the customer)')} required={false} confirmText={t('Decline request')}
          busy={busy === 'reject'} onSubmit={(reason) => act('reject', 'reject', reason ? { reason } : {})} onClose={() => setMode(null)} />
      )}

      {b.status === 'ACCEPTED' && (
        <div className="space-y-2">
          <Button size="lg" icon={Navigation} disabled={!isToday} loading={busy === 'depart'} onClick={() => act('depart', 'depart')}>{t('I am on my way')}</Button>
          {!isToday && <p className="text-xs text-muted">{t('You can start the trip on the booking date.')}</p>}
        </div>
      )}

      {b.status === 'ON_THE_WAY' && inspection && (
        <QuoteForm busy={busy === 'quote'} onSubmit={(items) => act('quote', 'quote', { items })} />
      )}
      {b.status === 'QUOTED' && !b.quote?.decision && (
        <Alert tone="info">{t('Waiting for the customer to approve your quote.')}</Alert>
      )}
      {readyToStart && (
        <OtpEntry label={t('Ask the customer for the start code')} buttonText={t('Start work')} busy={busy === 'start'}
          onSubmit={(otp) => act('start', 'start', { otp })} />
      )}
      {b.status === 'IN_PROGRESS' && (
        <OtpEntry label={t('Ask the customer for the finish code')} buttonText={t('Mark job done')} busy={busy === 'complete'}
          onSubmit={(otp) => act('complete', 'complete', { otp })} />
      )}

      {error && (
        <Alert tone="error">
          {t(error.message)}
          {error.details?.attemptsLeft !== undefined && ` ${t('({{n}} tries left)', { n: error.details.attemptsLeft })}`}
        </Alert>
      )}

      {mode === 'cancel' && (
        <ReasonForm label={t('Why are you cancelling? The customer will see this.')} confirmText={t('Cancel job')}
          busy={busy === 'cancel'} onSubmit={(reason) => act('cancel', 'cancel', { reason })} onClose={() => setMode(null)} />
      )}
      {canCancel && !mode && (
        <Button variant="ghost" size="sm" className="text-danger-ink" onClick={() => setMode('cancel')}>{t('Cancel this job')}</Button>
      )}
    </div>
  );
}
