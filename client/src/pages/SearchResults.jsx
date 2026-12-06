import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, ChevronDown, MapPin, MapPinOff, SearchX, Zap } from 'lucide-react';
import { providers } from '../api/endpoints.js';
import { useAsync } from '../hooks/useAsync.js';
import { useLocationChoice } from '../hooks/useLocationChoice.js';
import { CATEGORIES, categoryLabel, dateLabel, unitTime } from '../lib/format.js';
import { upcomingDates } from '../lib/slots.js';
import { CategoryIcon } from '../components/brand.jsx';
import LocationDialog from '../components/LocationDialog.jsx';
import ProviderCard from '../components/search/ProviderCard.jsx';
import { Button, ButtonLink, EmptyState, ErrorText, Select, SkeletonCards, Switch } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';

const TIME_UNITS = Array.from({ length: 31 }, (_, i) => 12 + i); // 6:00 AM to 9:00 PM

const toNumber = (v) => (v === null || v === '' ? null : Number(v));

export default function SearchResults() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const loc = useLocationChoice();
  const [editLocation, setEditLocation] = useState(false);

  const category = params.get('category');
  const lat = toNumber(params.get('lat'));
  const lng = toNumber(params.get('lng'));
  const urgent = params.get('urgent') === 'true';
  const date = params.get('date') || '';
  const startUnit = params.get('startUnit') ?? '';
  const valid = Boolean(CATEGORIES[category]) && Number.isFinite(lat) && Number.isFinite(lng);

  const { data, error, loading, reload } = useAsync(
    () => (valid
      ? providers.search({ category, lat, lng, urgent: urgent || undefined, date: date || undefined, startUnit: date && startUnit !== '' ? startUnit : undefined })
      : Promise.resolve(null)),
    [category, lat, lng, urgent, date, startUnit, valid],
  );
  const results = data?.results ?? [];

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === '' || v === false) next.delete(k);
      else next.set(k, String(v));
    }
    setParams(next, { replace: true });
  };

  const moveTo = (point) => update({ lat: point.lat.toFixed(5), lng: point.lng.toFixed(5) });

  if (!valid) {
    return (
      <EmptyState
        icon={MapPinOff} title={t('Pick a service and a location first')}
        action={<ButtonLink to="/" icon={MapPin}>{t('Start a search')}</ButtonLink>}
      >
        {t('This link is missing the service or the place to search around.')}
      </EmptyState>
    );
  }

  const placeLabel = loc.location && Math.abs(loc.location.lat - lat) < 1e-4 && Math.abs(loc.location.lng - lng) < 1e-4
    ? t(loc.location.label ?? 'Pinned on the map') : t('Chosen point');

  return (
    <div className="animate-fade-in">
      <div className="relative mb-6 overflow-hidden rounded-[2rem] border border-line bg-surface p-5 shadow-card sm:p-7">
        <div className="absolute inset-0 bg-mesh opacity-70" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-5">
          <CategoryIcon category={category} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-ink">{t('Ranked for you')}</p>
            <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{t('{{service}} near you', { service: categoryLabel(category) })}</h1>
            <button type="button" onClick={() => setEditLocation(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
              <MapPin className="size-4 text-primary" aria-hidden /> {placeLabel} <span className="text-primary-ink underline-offset-2 hover:underline">{t('Change')}</span>
            </button>
          </div>
          <label className="w-full sm:w-56">
            <span className="sr-only">{t('Service')}</span>
            <Select value={category} onChange={(e) => update({ category: e.target.value })}>
              {Object.keys(CATEGORIES).map((key) => <option key={key} value={key}>{categoryLabel(key)}</option>)}
            </Select>
          </label>
        </div>

        <div className="relative mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_auto_auto] sm:items-center">
          <div className="rounded-2xl border border-line bg-surface/80 px-4 py-3">
            <Switch
              checked={urgent} ariaLabel={t('Urgent')} onChange={(v) => update({ urgent: v, date: v ? null : date, startUnit: v ? null : startUnit })}
              label={<span className="inline-flex items-center gap-1.5"><Zap className="size-4 text-accent" aria-hidden /> {t('Urgent')}</span>}
              description={t('Ranks whoever can come soonest and nearest first.')}
            />
          </div>
          <label className="flex items-center gap-2">
            <CalendarClock className="size-5 shrink-0 text-muted" aria-hidden />
            <span className="sr-only">{t('Day')}</span>
            <Select value={date} disabled={urgent} onChange={(e) => update({ date: e.target.value, startUnit: e.target.value ? startUnit : null })} className="w-40">
              <option value="">{t('As soon as possible')}</option>
              {upcomingDates(7).map((d) => <option key={d} value={d}>{dateLabel(d)}</option>)}
            </Select>
          </label>
          <label>
            <span className="sr-only">{t('From')}</span>
            <Select value={startUnit} disabled={urgent || !date} onChange={(e) => update({ startUnit: e.target.value })} className="w-36">
              <option value="">{t('Any time')}</option>
              {TIME_UNITS.map((u) => <option key={u} value={u}>{t('From {{time}}', { time: unitTime(u) })}</option>)}
            </Select>
          </label>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted">
          {loading ? t('Finding who is free…') : results.length === 1 ? t('1 verified provider with a free slot in the next 48 hours') : t('{{count}} verified providers with a free slot in the next 48 hours', { count: results.length })}
        </p>
        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-1 font-semibold text-primary-ink">
            {t('How is this ordered?')} <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="absolute right-0 z-20 mt-2 w-80 rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed text-muted shadow-lift">
            {t('Each provider gets a score from six things: distance, rating, price, how reliably they accept and turn up, how soon they are free, and experience.')}
            {' '}{urgent ? t('Urgent search gives more weight to distance and the earliest slot.') : t('The chips on each card show the strongest reasons.')}
            {' '}{t('Only providers whose documents were checked by an admin are listed.')}
          </div>
        </details>
      </div>

      {loading && <SkeletonCards count={4} />}
      {!loading && error && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && results.length === 0 && (
        <EmptyState
          icon={SearchX} title={t('No {{service}} is free near this point yet', { service: categoryLabel(category) })}
          action={(
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" icon={MapPin} onClick={() => setEditLocation(true)}>{t('Change location')}</Button>
              {(date || urgent) && <Button variant="soft" onClick={() => update({ date: null, startUnit: null, urgent: null })}>{t('Clear time filters')}</Button>}
              <ButtonLink to="/#services" variant="ghost">{t('Try another service')}</ButtonLink>
            </div>
          )}
        >
          {t('Providers appear here only when their service area covers you and they have a free slot within 48 hours of the time you chose.')}
        </EmptyState>
      )}
      {!loading && !error && results.length > 0 && (
        <div className="grid gap-5 pt-2 md:grid-cols-2">
          {results.map((p, i) => <ProviderCard key={p.id} p={p} category={category} searchPoint={{ lat, lng }} best={i === 0 && results.length > 1} index={i} />)}
        </div>
      )}

      <p className="mt-8 text-center text-xs text-muted">
        {t('Not finding the right fit?')} <Link to="/" className="font-semibold text-primary-ink hover:underline">{t('Describe the problem')}</Link> {t('and we will suggest the service.')}
      </p>

      <LocationDialog
        {...loc} open={editLocation} onClose={() => setEditLocation(false)}
        onChosen={moveTo}
      />
    </div>
  );
}
