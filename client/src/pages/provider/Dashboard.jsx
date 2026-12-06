import { Link } from 'react-router-dom';
import {
  BellRing, CalendarCheck2, CheckCircle2, Circle, ClipboardList, Hourglass, Star, ThumbsUp, Wrench,
} from 'lucide-react';
import { bookings, documents, providers } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { useSocketEvent } from '../../hooks/useRealtime.jsx';
import BookingCard from '../../components/booking/BookingCard.jsx';
import { Alert, Card, CardTitle, EmptyState, ErrorText, PageHeader, SkeletonCards, Stat, Switch } from '../../components/ui.jsx';
import { indiaToday } from '../../lib/format.js';
import { tk } from '../../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const VERIFICATION_TEXT = {
  UNSUBMITTED: ['warning', tk('Upload an ID proof to get verified'), tk('Customers can find you only after an admin checks your documents.')],
  PENDING: ['info', tk('Your documents are being checked'), tk('An admin will check them soon. You can keep setting up your profile meanwhile.')],
  REJECTED: ['error', tk('Your documents were not accepted'), tk('Reason: {{note}}')],
  VERIFIED: ['success', tk('Documents checked by admin'), tk('Customers near you can find and book you.')],
};

function Checklist({ profile, docs }) {
  const { t } = useTranslation();
  const items = [
    [t('Choose your service categories'), profile.categories.length > 0, '/provider/profile'],
    [t('Set your location on the map'), Boolean(profile.location), '/provider/profile'],
    [t('Add at least one service with a price'), profile.services.some((s) => s.active), '/provider/services'],
    [t('Upload an ID proof'), docs.length > 0 || profile.verification.status === 'VERIFIED', '/provider/profile'],
  ];
  const done = items.filter(([, ok]) => ok).length;
  if (done === items.length) return null;
  return (
    <Card>
      <CardTitle icon={ClipboardList} title={t('Finish setting up')} subtitle={t('{{done}} of {{total}} done', { done, total: items.length })} />
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-aurora transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="space-y-2 text-sm">
        {items.map(([label, ok, to]) => (
          <li key={label} className="flex items-center gap-2.5">
            {ok ? <CheckCircle2 className="size-5 text-success" aria-hidden /> : <Circle className="size-5 text-line-strong" aria-hidden />}
            {ok ? <span className="text-muted line-through">{label}</span> : <Link to={to} className="font-semibold text-primary-ink hover:underline">{label}</Link>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Section({ icon: Icon, title, count, empty, list, note }) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
        <Icon className="size-5 text-primary" aria-hidden /> {title}
        {count > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-white">{count}</span>}
      </h2>
      {list.length === 0
        ? <EmptyState icon={Icon} title={empty} className="!py-8" />
        : <div className="space-y-3">{list.map((b, i) => <BookingCard key={b.id} b={b} role="provider" index={i} />)}</div>}
      {note && list.length > 0 && <p className="mt-2 text-xs text-muted">{note}</p>}
    </section>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const { data, error, loading, reload, setData } = useAsync(async () => {
    const [profile, docs, upcoming] = await Promise.all([providers.me(), documents.mine(), bookings.list({ scope: 'upcoming', limit: 50 })]);
    return { profile, docs: docs.documents, upcoming: upcoming.bookings };
  }, []);
  const { busy, error: toggleError, run } = useAction();
  // New requests and status changes appear without a page refresh.
  useSocketEvent('booking:updated', () => reload({ quiet: true }));

  if (loading) return <SkeletonCards count={4} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" />;
  if (error) return <ErrorText error={error} onRetry={reload} />;
  const { profile, docs, upcoming } = data;
  const [tone, title, text] = VERIFICATION_TEXT[profile.verification.status];
  const today = indiaToday();
  const requests = upcoming.filter((b) => b.status === 'PENDING');
  const todays = upcoming.filter((b) => b.status !== 'PENDING' && b.date === today);
  const later = upcoming.filter((b) => b.status !== 'PENDING' && b.date !== today);
  const s = profile.stats ?? {};
  const decided = (s.accepted ?? 0) + (s.rejected ?? 0) + (s.expired ?? 0);

  const setActive = (active) => run('active', async () => {
    const updated = await providers.updateMe({ active });
    setData({ ...data, profile: { ...profile, ...updated, active } });
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('Provider dashboard')}
        title={t('Hello, {{name}}', { name: profile.name.split(' ')[0] })}
        subtitle={t('Your requests and jobs at a glance. This page updates live.')}
        action={(
          <div className="rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-card">
            <Switch checked={profile.active} disabled={busy === 'active'} onChange={setActive}
              label={profile.active ? t('Taking new bookings') : t('Paused')} description={profile.active ? t('Customers can find you') : t('Hidden from search')} />
          </div>
        )}
      />
      {toggleError && <Alert tone="error">{t(toggleError.message)}</Alert>}
      <Alert tone={tone} title={t(title)}>{t(text, { note: profile.verification.note ?? '' })}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={BellRing} tone="orange" label={t('New requests')} value={requests.length} hint={t('Waiting for your answer')} />
        <Stat icon={CalendarCheck2} tone="blue" label={t('Jobs today')} value={todays.length} />
        <Stat icon={Star} tone="amber" label={t('Rating')} value={profile.rating.count ? profile.rating.average.toFixed(1) : t('New')} hint={profile.rating.count ? t('{{count}} reviews', { count: profile.rating.count }) : t('No reviews yet')} />
        <Stat icon={ThumbsUp} tone="green" label={t('Accepted')} value={decided ? `${Math.round(((s.accepted ?? 0) / decided) * 100)}%` : '–'} hint={t('{{count}} jobs completed', { count: s.completed ?? 0 })} />
      </div>

      <Checklist profile={profile} docs={docs} />
      <Section icon={Hourglass} title={t('New requests')} count={requests.length} empty={t('No new requests right now')} list={requests}
        note={t('Requests expire 15 minutes after they are made. Open one to accept it.')} />
      <Section icon={Wrench} title={t('Today')} empty={t('No jobs today')} list={todays} />
      {later.length > 0 && <Section icon={CalendarCheck2} title={t('Coming up')} list={later} />}
    </div>
  );
}
