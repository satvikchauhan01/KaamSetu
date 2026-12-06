import { CalendarCheck2, Check, KeyRound, ShieldCheck } from 'lucide-react';
import { CategoryIcon } from '../brand.jsx';
import { tk } from '../../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const STEPS = [tk('Requested'), tk('Accepted'), tk('On the way'), tk('Done')];

// Decorative picture of how a booking looks in the app. It is an illustration, not
// data: no names, ratings or counts (Rule Book R8.1).
export default function HeroArt({ className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`relative ${className}`} aria-hidden>
      <div className="absolute -inset-6 rounded-[3rem] bg-aurora opacity-20 blur-3xl dark:opacity-30" />
      <div className="relative mx-auto max-w-sm">
        <div className="animate-float rounded-3xl border border-line bg-surface p-5 shadow-lift">
          <div className="flex items-center gap-3">
            <CategoryIcon category="electrician" />
            <div>
              <p className="font-bold text-ink">{t('Ceiling fan repair')}</p>
              <p className="text-xs text-muted">{t('Today')} · 4:00 PM – 5:00 PM</p>
            </div>
          </div>
          <div className="mt-5 flex items-center">
            {STEPS.map((s, i) => (
              <div key={s} className="flex flex-1 items-center last:flex-none">
                <span className={`grid size-7 place-items-center rounded-full text-[11px] font-bold ${i < 3 ? 'bg-primary text-primary-fg' : 'bg-surface-3 text-muted'}`}>
                  {i < 2 ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                {i < STEPS.length - 1 && <span className={`mx-1 h-0.5 flex-1 rounded ${i < 2 ? 'bg-primary' : 'bg-surface-3'}`} />}
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] font-semibold text-muted">
            {STEPS.map((s) => <span key={s}>{t(s)}</span>)}
          </div>
          <div className="mt-5 flex items-center gap-2 rounded-2xl bg-success-soft px-3 py-2 text-xs font-semibold text-success-ink">
            <CalendarCheck2 className="size-4" /> {t('This slot is held only for you')}
          </div>
        </div>

        <div className="absolute -left-16 top-48 w-52 animate-float rounded-3xl border border-line bg-surface p-4 shadow-lift [animation-delay:-2s]">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <span className="grid size-7 place-items-center rounded-lg bg-primary-soft text-primary-ink"><KeyRound className="size-4" /></span>
            {t('Start code')}
          </div>
          <div className="mt-3 flex gap-2">
            {[0, 1, 2, 3].map((i) => <span key={i} className="grid h-10 flex-1 place-items-center rounded-xl bg-surface-2 text-xl font-extrabold text-ink">•</span>)}
          </div>
          <p className="mt-2 text-[11px] text-muted">{t('Share it only when the worker is at your door.')}</p>
        </div>

        <div className="absolute -right-10 -top-8 animate-float rounded-2xl border border-line bg-surface px-4 py-3 shadow-lift [animation-delay:-4s]">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <ShieldCheck className="size-5 text-success" /> {t('Documents checked by admin')}
          </div>
        </div>

        <div className="absolute -bottom-20 right-0 flex gap-2">
          {['plumber', 'ac_repair', 'home_cleaning'].map((c, i) => (
            <span key={c} className="animate-float" style={{ animationDelay: `${-i * 1.3}s` }}><CategoryIcon category={c} /></span>
          ))}
        </div>
      </div>
    </div>
  );
}
