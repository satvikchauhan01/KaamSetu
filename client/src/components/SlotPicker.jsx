import { useEffect, useState } from 'react';
import { CalendarX2, Moon, Sun, Sunrise } from 'lucide-react';
import { bookings } from '../api/endpoints.js';
import { useAsync } from '../hooks/useAsync.js';
import { addDays, dateLabel, indiaToday, unitTime } from '../lib/format.js';
import { currentLocale, tk } from '../lib/i18nText.js';
import { groupStarts, upcomingDates } from '../lib/slots.js';
import { ErrorText, Skeleton } from './ui.jsx';
import { useTranslation } from 'react-i18next';

const GROUP_ICON = { Morning: Sunrise, Afternoon: Sun, Evening: Moon };
const GROUP_TEXT = { Morning: tk('Morning'), Afternoon: tk('Afternoon'), Evening: tk('Evening') };

function DayButton({ date, active, onClick }) {
  const { t } = useTranslation();
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  const label = dateLabel(date);
  const today = indiaToday();
  const named = date === today || date === addDays(today, 1);
  const locale = currentLocale();
  return (
    <button
      type="button" onClick={onClick} aria-pressed={active}
      aria-label={`${label}, ${day.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}`}
      className={`flex w-[72px] shrink-0 flex-col items-center rounded-2xl border px-2 py-2.5 transition
        ${active ? 'border-primary bg-primary text-primary-fg shadow-glow' : 'border-line bg-surface text-ink hover:border-primary/40'}`}
    >
      <span className={`text-[11px] font-semibold uppercase ${active ? 'text-primary-fg/80' : 'text-muted'}`}>
        {named ? label : day.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })}
      </span>
      <span className="text-xl font-extrabold leading-tight">{d}</span>
      <span className={`text-[11px] ${active ? 'text-primary-fg/80' : 'text-muted'}`}>{day.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' })}</span>
    </button>
  );
}

// Free start times for one service. The list is only a hint: the server's slot lock
// decides at booking time (R4.2), so a slot can still be taken by someone faster.
export default function SlotPicker({ serviceId, value, onChange, days = 7 }) {
  const { t } = useTranslation();
  const dates = upcomingDates(days);
  const [date, setDate] = useState(value?.date ?? dates[0]);
  const { data, error, loading, reload } = useAsync(() => bookings.slots(serviceId, date), [serviceId, date]);

  // Follow a slot chosen from outside, e.g. "book the next free slot instead".
  useEffect(() => {
    if (value?.date) setDate(value.date);
  }, [value?.date]);
  const groups = groupStarts(data?.starts ?? []);

  return (
    <div className="space-y-5">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 no-scrollbar">
        {dates.map((d) => <DayButton key={d} date={d} active={d === date} onClick={() => { setDate(d); onChange(null); }} />)}
      </div>
      {loading && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
      )}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && groups.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center">
          <CalendarX2 className="size-7 text-muted" aria-hidden />
          <p className="mt-2 text-sm font-semibold text-ink">{t('No free time on {{day}}', { day: dateLabel(date) })}</p>
          <p className="text-xs text-muted">{t('Try another day above.')}</p>
        </div>
      )}
      {!loading && !error && groups.map(([name, units]) => {
        const Icon = GROUP_ICON[name];
        return (
          <div key={name}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
              <Icon className="size-3.5" aria-hidden /> {t(GROUP_TEXT[name])}
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {units.map((u) => {
                const selected = value?.date === date && value?.startUnit === u;
                return (
                  <button
                    key={u} type="button" aria-pressed={selected} onClick={() => onChange({ date, startUnit: u })}
                    className={`h-10 rounded-xl border text-sm font-semibold tabular-nums transition
                      ${selected ? 'border-primary bg-primary text-primary-fg shadow-glow' : 'border-line bg-surface text-ink hover:border-primary/50 hover:bg-primary-soft'}`}
                  >
                    {unitTime(u)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
