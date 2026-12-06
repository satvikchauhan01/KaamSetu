import { useState } from 'react';

const shortDate = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
};

// Bookings per day: one series, one hue, so no legend (the card title names it).
// Hovering or focusing a column shows its exact value; a table view sits below.
export function DayBars({ data, label = 'jobs' }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  const ticks = [max, Math.round(max / 2), 0].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div>
      <div className="relative flex h-48 gap-3">
        <div className="flex flex-col justify-between py-0 text-right text-[11px] tabular-nums text-muted" aria-hidden>
          {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{t}</span>)}
        </div>
        <div className="relative flex-1">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden>
            {ticks.map((t) => <span key={t} className="border-t border-dashed border-line" />)}
          </div>
          <div className="relative flex h-full items-end gap-[2px]" role="list" aria-label={`${label} per day`}>
            {data.map((d, i) => (
              <button
                key={d.date} type="button" role="listitem"
                aria-label={`${shortDate(d.date)}: ${d.count} ${label}`}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
                className="group relative flex h-full flex-1 items-end outline-none"
              >
                <span
                  className={`w-full rounded-t-[4px] transition-colors ${active === i ? 'bg-primary-hover' : 'bg-primary'} ${d.count === 0 ? 'opacity-0' : ''}`}
                  style={{ height: `${(d.count / max) * 100}%` }}
                />
                {active === i && (
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lift">
                    <span className="block text-muted">{shortDate(d.date)}</span>
                    <span className="font-bold text-ink">{d.count} {label}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-8 mt-2 flex gap-[2px] text-[11px] text-muted" aria-hidden>
        {data.map((d, i) => (
          <span key={d.date} className={`flex-1 whitespace-nowrap text-center ${d.today ? 'font-bold text-ink' : ''}`}>
            {d.today ? 'Today' : i === 0 || i === data.length - 1 ? shortDate(d.date) : ''}
          </span>
        ))}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-semibold text-primary-ink">Show as table ({total} in all)</summary>
        <table className="mt-2 w-full text-left">
          <thead><tr className="text-muted"><th className="py-1 font-semibold">Day</th><th className="py-1 text-right font-semibold">{label}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1">{shortDate(d.date)}</td><td className="py-1 text-right tabular-nums">{d.count}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

// Horizontal bars with the label and value as text beside each bar (values are
// in text ink, the bar only carries length).
export function BarList({ rows, empty = 'No data yet.' }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${r.value}`}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 truncate text-ink-2">{r.icon}{r.label}</span>
            <span className="font-bold tabular-nums text-ink">{r.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
