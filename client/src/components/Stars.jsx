import { useState } from 'react';
import { Star } from 'lucide-react';
import { tk } from '../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const SIZE = { sm: 'size-4', md: 'size-5', lg: 'size-8' };
const WORDS = ['', tk('Poor'), tk('Below average'), tk('Okay'), tk('Good'), tk('Excellent')];

// Read-only stars, or a 1 to 5 picker when onChange is given.
export default function Stars({ value = 0, onChange, size = 'md' }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  if (!onChange) {
    return (
      <span className="inline-flex gap-0.5" aria-label={t('{{value}} out of 5', { value })} role="img">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className={`${SIZE[size]} ${n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-surface-3 text-surface-3'}`} aria-hidden />
        ))}
      </span>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" role="radiogroup" aria-label={t('Rating')} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n} type="button" role="radio" aria-checked={value === n} aria-label={n > 1 ? t('{{count}} stars', { count: n }) : t('1 star')}
            onClick={() => onChange(n)} onMouseEnter={() => setHover(n)}
            className="rounded-lg p-0.5 transition hover:scale-110 focus-visible:ring-4 focus-visible:ring-primary/20"
          >
            <Star className={`${SIZE[size]} transition ${n <= shown ? 'fill-amber-400 text-amber-400' : 'text-line-strong'}`} aria-hidden />
          </button>
        ))}
      </div>
      {shown > 0 && <span className="text-sm font-semibold text-ink-2">{t(WORDS[shown])}</span>}
    </div>
  );
}
