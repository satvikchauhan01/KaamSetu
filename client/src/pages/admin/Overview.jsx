import { Link } from 'react-router-dom';
import {
  BrainCircuit, CalendarRange, ClipboardCheck, FileClock, IndianRupee, MessageSquareWarning, RefreshCw, ShieldCheck, Star, Users,
} from 'lucide-react';
import { admin } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import { CategoryIcon } from '../../components/brand.jsx';
import { BarList, DayBars } from '../../components/admin/Charts.jsx';
import { Badge, Button, Card, CardTitle, ErrorText, PageHeader, SkeletonCards, Stat } from '../../components/ui.jsx';
import { STATUS, categoryLabel, rupees } from '../../lib/format.js';

const sum = (obj = {}) => Object.values(obj).reduce((s, n) => s + n, 0);
const ACTION_TEXT = (a) => a.replaceAll('_', ' ').replaceAll('.', ' · ').toLowerCase();
const METHOD_TEXT = { M1: 'Keywords (M1)', M2: 'Built-in model (M2)', M3: 'LLM fallback (M3)', none: 'No letters' };

export default function Overview() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [stats, logs] = await Promise.all([admin.stats(), admin.auditLogs({ limit: 8 })]);
    return { stats, logs: logs.logs };
  }, []);

  if (loading) return <SkeletonCards count={4} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" />;
  if (error) return <ErrorText error={error} onRetry={reload} />;
  const { stats: s, logs } = data;
  const pendingVerification = s.providers.PENDING ?? 0;
  const openIssues = (s.issues.OPEN ?? 0) + (s.issues.REVISIT_BOOKED ?? 0);
  const active = ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'QUOTED', 'IN_PROGRESS'].reduce((n, k) => n + (s.bookings.byStatus[k] ?? 0), 0);
  const classifierRows = Object.entries(s.classifier);
  const chosen = classifierRows.reduce((n, [, r]) => n + r.chosen, 0);
  const agreed = classifierRows.reduce((n, [, r]) => n + r.agreed, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin console" title="Overview"
        subtitle={`Live counts from the database, as of ${new Date(s.generatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.`}
        action={<Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => reload()}>Refresh</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} tone="violet" label="Users" value={sum(s.users)} hint={`${s.users.customer ?? 0} customers · ${s.users.provider ?? 0} providers`} />
        <Stat icon={ClipboardCheck} tone="blue" label="Bookings" value={sum(s.bookings.byStatus)} hint={`${active} active now`} />
        <Stat icon={IndianRupee} tone="green" label="Paid" value={rupees(s.payments.paidPaise)} hint={`${s.payments.paidCount} payment${s.payments.paidCount === 1 ? '' : 's'}`} />
        <Stat icon={Star} tone="amber" label="Reviews" value={s.reviews.count ? s.reviews.average.toFixed(1) : '–'} hint={`${s.reviews.count} review${s.reviews.count === 1 ? '' : 's'}`} />
      </div>

      {(pendingVerification > 0 || openIssues > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {pendingVerification > 0 && (
            <Link to="/admin/providers" className="flex items-center gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4 text-warning-ink transition hover:-translate-y-0.5">
              <ShieldCheck className="size-6" aria-hidden /><span className="font-semibold">{pendingVerification} provider{pendingVerification === 1 ? '' : 's'} waiting for document checks</span>
            </Link>
          )}
          {openIssues > 0 && (
            <Link to="/admin/issues" className="flex items-center gap-3 rounded-2xl border border-danger/25 bg-danger-soft p-4 text-danger-ink transition hover:-translate-y-0.5">
              <MessageSquareWarning className="size-6" aria-hidden /><span className="font-semibold">{openIssues} open issue{openIssues === 1 ? '' : 's'} to look at</span>
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardTitle icon={CalendarRange} title="Jobs per day" subtitle="Bookings by job date: the last 7 days and the next 7" />
          <DayBars data={s.bookings.perDay} label="jobs" />
        </Card>
        <Card>
          <CardTitle icon={ClipboardCheck} title="Bookings by status" />
          <ul className="space-y-2.5">
            {Object.entries(STATUS).map(([key, st]) => (
              <li key={key} className="flex items-center justify-between gap-2 text-sm">
                <Badge tone={st.tone} dot>{st.label}</Badge>
                <span className="font-bold tabular-nums">{s.bookings.byStatus[key] ?? 0}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={ClipboardCheck} title="Bookings by service" />
          <BarList rows={s.bookings.byCategory.map((r) => ({ key: r.category, label: categoryLabel(r.category), value: r.count, icon: <CategoryIcon category={r.category} size="sm" className="!size-6 !rounded-md [&_svg]:!size-3.5" /> }))} empty="No bookings yet." />
        </Card>
        <Card>
          <CardTitle icon={BrainCircuit} title="Problem classifier" subtitle={chosen ? `${agreed} of ${chosen} customer choices matched the suggestion` : 'No customer choices recorded yet'} />
          <BarList rows={classifierRows.map(([m, r]) => ({ key: m, label: METHOD_TEXT[m] ?? m, value: r.requests }))} empty="Nobody has described a problem yet." />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={ShieldCheck} title="Providers by verification" />
          <BarList rows={[['VERIFIED', 'Documents checked'], ['PENDING', 'Waiting for check'], ['REJECTED', 'Not accepted'], ['UNSUBMITTED', 'No documents yet']]
            .map(([k, label]) => ({ key: k, label, value: s.providers[k] ?? 0 }))} />
        </Card>
        <Card>
          <CardTitle icon={FileClock} title="Recent admin actions" subtitle="From the audit log" />
          {logs.length === 0 && <p className="py-6 text-center text-sm text-muted">No admin actions yet.</p>}
          <ul className="space-y-3">
            {logs.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 text-sm">
                <span className="capitalize text-ink-2">{ACTION_TEXT(l.action)} <span className="text-muted">· {l.targetType.toLowerCase()}</span></span>
                <span className="shrink-0 text-xs text-muted">{new Date(l.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
