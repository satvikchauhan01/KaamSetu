import { useEffect, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { Alert, Button, Modal } from './ui.jsx';
import MapPicker from './LazyMapPicker.jsx';
import { DEMO_CITY } from '../lib/config.js';
import { tk } from '../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const PINNED = tk('Pinned on the map');

// "Where do you need the service?" Uses the device location, or a point picked on
// the map. The point stays on this device until the customer searches or books.
export default function LocationDialog({ open, onClose, location, choose, locateDevice, onChosen }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(location);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Each time it opens, start from the saved point (it may have changed elsewhere).
  useEffect(() => {
    if (open) {
      setDraft(location);
      setError(null);
    }
  }, [open, location]);

  const fromDevice = async () => {
    setBusy(true);
    setError(null);
    try {
      const value = await locateDevice();
      setDraft(value);
      onChosen?.(value);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    const value = { ...draft, label: draft.label ?? PINNED };
    choose(value);
    onChosen?.(value);
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose} size="lg"
      title={t('Where do you need the service?')}
      description={t('Only verified providers who travel to this point are shown. Your exact address is asked only when you book.')}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button icon={MapPin} disabled={!draft} onClick={confirm}>{t('Use this point')}</Button>
        </>
      )}
    >
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" className="flex-1" icon={LocateFixed} loading={busy} onClick={fromDevice}>{t('Use my current location')}</Button>
        {import.meta.env.DEV && (
          <Button variant="secondary" icon={MapPin} onClick={() => {
            const value = { lat: DEMO_CITY.lat, lng: DEMO_CITY.lng, label: DEMO_CITY.name };
            choose(value);
            onChosen?.(value);
            onClose();
          }}>
            {t('Use {{city}} (demo city)', { city: DEMO_CITY.name })}
          </Button>
        )}
      </div>
      {error && <Alert tone="warning" className="mt-3">{t(error)}</Alert>}
      <div className="my-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted">
        <span className="h-px flex-1 bg-line" /> {t('or tap the map')} <span className="h-px flex-1 bg-line" />
      </div>
      <MapPicker value={draft} onChange={(v) => setDraft({ ...v, label: PINNED })} height={320} />
    </Modal>
  );
}
