import { Link } from 'react-router-dom';
import {
  ArrowRight, Award, BadgeIndianRupee, Clock3, MapPin, ShieldCheck, Sparkles, Star, ThumbsUp, Trophy,
} from 'lucide-react';
import { Avatar, Badge } from '../ui.jsx';
import { priceLabel, rupees } from '../../lib/format.js';
import { reasonText, slotWhen } from '../../lib/reasons.js';
import { useTranslation } from 'react-i18next';

const REASON_ICON = {
  distance: MapPin, rating: Star, price: BadgeIndianRupee, reliability: ThumbsUp, time: Clock3, experience: Award, new: Sparkles,
};

export function RatingPill({ rating }) {
  const { t } = useTranslation();
  if (!rating?.count) return <Badge tone="violet" icon={Sparkles}>{t('New')}</Badge>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-bold text-ink">
      <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
      {rating.average.toFixed(1)}
      <span className="font-medium text-muted" title={t('{{count}} reviews', { count: rating.count })}>({rating.count})</span>
    </span>
  );
}

// One ranked provider. Every label here comes from the server's ranking (reasons,
// earliest slot, score), so the card explains the order instead of hiding it.
export default function ProviderCard({ p, category, searchPoint, best = false, index = 0 }) {
  const { t } = useTranslation();
  const coords = searchPoint && Number.isFinite(searchPoint.lat) && Number.isFinite(searchPoint.lng)
    ? `&lat=${searchPoint.lat.toFixed(5)}&lng=${searchPoint.lng.toFixed(5)}` : '';
  const to = `/providers/${p.id}?category=${category}${coords}`;
  // The rating pill already says New, so that reason is not repeated as a chip.
  const reasons = (p.reasons ?? []).filter((r) => r.factor !== 'new');
  return (
    <article
      style={{ animationDelay: `${index * 50}ms` }}
      className={`group relative flex animate-fade-up flex-col rounded-(--radius-card) border bg-surface p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lift
        ${best ? 'border-primary/50 ring-4 ring-primary/10' : 'border-line hover:border-primary/40'}`}
    >
      {best && (
        <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-aurora px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-glow">
          <Trophy className="size-3.5" aria-hidden /> {t('Best match')}
        </span>
      )}
      <div className="flex items-start gap-4">
        <Avatar name={p.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="truncate text-lg font-bold">
              <Link to={to} className="after:absolute after:inset-0 focus:outline-none">{p.name}</Link>
            </h2>
            <RatingPill rating={p.rating} />
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
            <MapPin className="size-3.5" aria-hidden /> {p.area || t('Area not set')} · {t('{{km}} km away', { km: p.distanceKm })}
          </p>
          <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-success-ink">
            <ShieldCheck className="size-4" aria-hidden /> {t('Documents checked by admin')}
            {p.experienceYears > 0 && <span className="font-medium text-muted"> · {t('{{n}} yrs experience', { n: p.experienceYears })}</span>}
          </p>
        </div>
      </div>

      {reasons.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label={t('Why this provider is shown here')}>
          {reasons.map((r) => {
            const Icon = REASON_ICON[r.factor] ?? Sparkles;
            return (
              <li key={r.factor} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2">
                <Icon className="size-3.5 text-primary" aria-hidden /> {reasonText(r, p.earliestSlot)}
              </li>
            );
          })}
        </ul>
      )}

      {p.services?.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line text-sm">
          {p.services.slice(0, 3).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="truncate text-ink-2">{s.title}</span>
              <span className="shrink-0 font-semibold text-ink">{priceLabel(s)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        <div className="text-sm">
          <p className="inline-flex items-center gap-1.5 font-semibold text-success-ink">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-success" /></span>
            {p.earliestSlot ? t('Free {{when}}', { when: slotWhen(p.earliestSlot) }) : t('Free soon')}
          </p>
          <p className="text-xs text-muted">{t('Starting price')} <strong className="text-ink">{rupees(p.startingPricePaise)}</strong></p>
        </div>
        <span className="relative z-10 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-fg shadow-sm transition group-hover:bg-primary-hover group-hover:shadow-glow">
          {t('See slots')} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </article>
  );
}
