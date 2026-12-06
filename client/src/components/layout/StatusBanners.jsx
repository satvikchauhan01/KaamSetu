import { Clock, WifiOff } from 'lucide-react';
import { useOnline } from '../../hooks/useOnline.js';
import { useMeta } from '../../hooks/useMeta.jsx';
import { clockLooksWrong } from '../../lib/clock.js';
import { useTranslation } from 'react-i18next';

// Thin bars above the header: no network (EC-45), or a phone clock that is far off
// (EC-29; times on screen already use the server clock, this only explains it).
export default function StatusBanners() {
  const { t } = useTranslation();
  const online = useOnline();
  const { clockOffsetMs } = useMeta();
  const bar = 'flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold';
  return (
    <>
      {!online && (
        <div className={`${bar} bg-ink text-canvas`} role="status">
          <WifiOff className="size-4" aria-hidden /> {t('You are offline. Changes will not be saved until the connection is back.')}
        </div>
      )}
      {online && clockLooksWrong(clockOffsetMs) && (
        <div className={`${bar} bg-warning-soft text-warning-ink`} role="status">
          <Clock className="size-4" aria-hidden /> {t('Your device clock looks wrong. KaamSetu is showing times from its own clock.')}
        </div>
      )}
    </>
  );
}
