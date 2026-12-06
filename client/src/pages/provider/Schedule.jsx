import { useState } from 'react';
import { CalendarOff, Clock, Save, Trash2, Truck } from 'lucide-react';
import { availability } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import {
  Alert, Button, Card, CardTitle, Checkbox, ErrorText, Field, Input, PageHeader, Select, SkeletonCards, Switch,
} from '../../components/ui.jsx';
import { dateLabel, indiaToday, unitTime } from '../../lib/format.js';
import { DAY_NAMES, daysToWeekly, weeklyToDays } from '../../lib/slots.js';
import { tr } from '../../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const UNITS = Array.from({ length: 49 }, (_, u) => u); // 0..48, 48 = midnight (end only)
const timeOption = (u) => <option key={u} value={u}>{u === 48 ? tr('12:00 AM (midnight)') : unitTime(u)}</option>;
const hours = (d) => (d.endUnit - d.startUnit) / 2;

function WeeklyHours({ initial }) {
  const { t } = useTranslation();
  const [days, setDays] = useState(() => weeklyToDays(initial.weekly));
  const [buffer, setBuffer] = useState(initial.travelBufferUnits);
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);

  const update = (day, patch) => { setSaved(false); setDays(days.map((d) => (d.day === day ? { ...d, ...patch } : d))); };
  const invalid = days.some((d) => d.on && d.endUnit <= d.startUnit);
  const total = days.filter((d) => d.on && d.endUnit > d.startUnit).reduce((sum, d) => sum + hours(d), 0);

  const save = () => run('save', async () => {
    setSaved(false);
    await availability.replace({ weekly: daysToWeekly(days), travelBufferUnits: buffer });
    setSaved(true);
  });

  return (
    <Card className="space-y-5">
      <CardTitle icon={Clock} title={t('Weekly working hours')} subtitle={t('{{count}} hours a week', { count: total })} />
      <div className="space-y-2">
        {days.map((d) => (
          <div key={d.day} className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition ${d.on ? 'border-line bg-surface' : 'border-dashed border-line bg-surface-2/50'}`}>
            <div className="w-40">
              <Switch checked={d.on} onChange={(on) => update(d.day, { on })} label={t(DAY_NAMES[d.day])} ariaLabel={t('Work on {{day}}', { day: t(DAY_NAMES[d.day]) })} />
            </div>
            {d.on ? (
              <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
                <Select className="w-36" aria-label={t('{{day}} start', { day: t(DAY_NAMES[d.day]) })} value={d.startUnit} onChange={(e) => update(d.day, { startUnit: Number(e.target.value) })}>{UNITS.slice(0, 48).map(timeOption)}</Select>
                <span className="text-muted">{t('to')}</span>
                <Select className="w-48" aria-label={t('{{day}} end', { day: t(DAY_NAMES[d.day]) })} value={d.endUnit} onChange={(e) => update(d.day, { endUnit: Number(e.target.value) })}>{UNITS.slice(1).map(timeOption)}</Select>
                {d.endUnit > d.startUnit && <span className="ml-auto text-xs font-semibold text-muted">{t('{{count}} h', { count: hours(d) })}</span>}
              </div>
            ) : <span className="text-sm text-muted">{t('Day off')}</span>}
          </div>
        ))}
      </div>
      <Checkbox
        checked={buffer === 1} onChange={(e) => { setSaved(false); setBuffer(e.target.checked ? 1 : 0); }}
        label={<span className="inline-flex items-center gap-1.5"><Truck className="size-4 text-muted" aria-hidden /> {t('Keep 30 minutes free after each job for travel')}</span>}
      />
      {invalid && <Alert tone="warning">{t('On some days the end time is not after the start time.')}</Alert>}
      {error && <Alert tone="error">{t(error.message)}</Alert>}
      {saved && <Alert tone="success">{t('Working hours saved. Existing bookings are not affected.')}</Alert>}
      <Button icon={Save} onClick={save} loading={busy === 'save'} disabled={invalid}>{t('Save hours')}</Button>
    </Card>
  );
}

function Blocks() {
  const { t } = useTranslation();
  const today = indiaToday();
  const { data, reload } = useAsync(() => availability.blocks(), []);
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({ date: today, startUnit: 18, endUnit: 36, reason: '' });

  const add = (e) => {
    e.preventDefault();
    run('add', async () => {
      await availability.addBlock({ ...form, reason: form.reason.trim() || undefined });
      setForm({ ...form, reason: '' });
      reload({ quiet: true });
    });
  };
  const remove = (id) => run(id, async () => { await availability.removeBlock(id); reload({ quiet: true }); });

  return (
    <Card className="space-y-5">
      <CardTitle icon={CalendarOff} title={t('Time off')} subtitle={t('Block a few hours or a whole day. Customers cannot book blocked time.')} />
      <form onSubmit={add} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_1fr_auto] lg:items-end">
        <Field label={t('Date')}><Input type="date" min={today} required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label={t('From')}><Select value={form.startUnit} onChange={(e) => setForm({ ...form, startUnit: Number(e.target.value) })}>{UNITS.slice(0, 48).map(timeOption)}</Select></Field>
        <Field label={t('To')}><Select value={form.endUnit} onChange={(e) => setForm({ ...form, endUnit: Number(e.target.value) })}>{UNITS.slice(1).map(timeOption)}</Select></Field>
        <Field label={t('Reason')} optional><Input maxLength={120} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder={t('Only you see it')} /></Field>
        <Button type="submit" loading={busy === 'add'} disabled={form.endUnit <= form.startUnit}>{t('Block time')}</Button>
      </form>
      {error && <Alert tone="error">{t(error.message)}</Alert>}
      <ul className="space-y-2">
        {(data?.blocks ?? []).map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-2.5 text-sm">
            <span>
              <span className="font-semibold text-ink">{dateLabel(b.date)}</span>
              <span className="text-muted">, {t('{{from}} to {{to}}', { from: unitTime(b.startUnit), to: b.endUnit === 48 ? t('midnight') : unitTime(b.endUnit) })}{b.reason ? ` · ${b.reason}` : ''}</span>
            </span>
            <Button variant="ghost" size="sm" icon={Trash2} loading={busy === b.id} onClick={() => remove(b.id)}>{t('Remove')}</Button>
          </li>
        ))}
        {data?.blocks?.length === 0 && <li className="rounded-2xl bg-surface-2 px-4 py-4 text-center text-sm text-muted">{t('No time off planned.')}</li>}
      </ul>
    </Card>
  );
}

export default function Schedule() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useAsync(() => availability.me(), []);

  if (loading) return <SkeletonCards count={2} className="space-y-4" />;
  if (error) return <ErrorText error={error} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('Provider')} title={t('Schedule')} subtitle={t('Customers can only book times inside your working hours.')} />
      <WeeklyHours initial={data} />
      <Blocks />
    </div>
  );
}
