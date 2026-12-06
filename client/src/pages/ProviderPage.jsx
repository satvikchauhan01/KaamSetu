import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck, Briefcase, CalendarDays, Clock3, LogIn, MapPinned, MessageSquareQuote, Route, ShieldCheck, Wrench,
} from 'lucide-react';
import { providers, reviews } from '../api/endpoints.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLocationChoice } from '../hooks/useLocationChoice.js';
import { categoryLabel, durationLabel, priceLabel } from '../lib/format.js';
import { currentLocale } from '../lib/i18nText.js';
import { roleLabel } from '../components/layout/nav.js';
import { CategoryIcon } from '../components/brand.jsx';
import SlotPicker from '../components/SlotPicker.jsx';
import BookingForm from '../components/BookingForm.jsx';
import Stars from '../components/Stars.jsx';
import { RatingPill } from '../components/search/ProviderCard.jsx';
import { Alert, Avatar, Badge, ButtonLink, Card, CardTitle, ErrorText, Skeleton } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';

function ServiceOption({ s, selected, onSelect }) {
  const { t } = useTranslation();
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition
      ${selected ? 'border-primary bg-primary-soft/60 ring-4 ring-primary/10' : 'border-line hover:border-primary/40'}`}>
      <input type="radio" name="service" className="sr-only" checked={selected} onChange={onSelect} />
      <CategoryIcon category={s.category} size="sm" className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="font-semibold text-ink">{s.title}</span>
          <span className="shrink-0 font-bold text-ink">{priceLabel(s)}</span>
        </span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden />{durationLabel(s.durationMinutes)}</span>
          {s.warrantyDays > 0 && <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5" aria-hidden />{t('{{n}}-day warranty', { n: s.warrantyDays })}</span>}
        </span>
        {s.description && <span className="mt-1.5 block text-xs text-ink-2">{s.description}</span>}
        {s.pricingModel === 'INSPECTION' && (
          <span className="mt-1.5 block text-xs text-info-ink">{t('The provider checks the problem first and sends a quote. Work starts only if you approve it.')}</span>
        )}
      </span>
    </label>
  );
}

function Step({ n, title, done, children }) {
  return (
    <div className="relative pl-11">
      <span className={`absolute left-0 top-0 grid size-8 place-items-center rounded-full text-sm font-bold ${done ? 'bg-success text-white' : 'bg-primary text-primary-fg'}`}>
        {done ? <BadgeCheck className="size-4" aria-hidden /> : n}
      </span>
      <h2 className="mb-4 pt-1 text-base font-bold">{title}</h2>
      {children}
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
      <div className="space-y-4"><Skeleton className="h-56 rounded-3xl" /><Skeleton className="h-72 rounded-3xl" /></div>
      <Skeleton className="h-[480px] rounded-3xl" />
    </div>
  );
}

export default function ProviderPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const here = useLocation();
  const { user } = useAuth();
  const { location } = useLocationChoice();
  const { data: p, error, loading, reload } = useAsync(() => providers.get(id), [id]);
  const { data: rv } = useAsync(() => reviews.forProvider(id), [id]);
  const [serviceId, setServiceId] = useState(null);
  const [slot, setSlot] = useState(null);

  useEffect(() => {
    if (!p || serviceId) return;
    const preferred = p.services.find((s) => s.category === params.get('category')) ?? p.services[0];
    setServiceId(preferred?.id ?? null);
  }, [p, serviceId, params]);

  if (loading) return <PageSkeleton />;
  if (error) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <ErrorText error={error.status === 404 ? { message: t('This provider is not available any more. They may have paused their account.') } : error} onRetry={error.status === 404 ? undefined : reload} />
        <div className="mt-4 text-center"><ButtonLink to="/" variant="secondary">{t('Find another provider')}</ButtonLink></div>
      </div>
    );
  }
  const service = p.services.find((s) => s.id === serviceId);
  const qLat = Number(params.get('lat'));
  const qLng = Number(params.get('lng'));
  const initialPoint = params.get('lat') && params.get('lng') && Number.isFinite(qLat) && Number.isFinite(qLng)
    ? { lat: qLat, lng: qLng } : location;
  const next = encodeURIComponent(here.pathname + here.search);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
      <div className="space-y-6">
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-24 bg-aurora opacity-90" aria-hidden />
          <div className="relative pt-10">
            <Avatar name={p.name} size="xl" className="ring-4 ring-surface" />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-extrabold">{p.name}</h1>
              <RatingPill rating={p.rating} />
            </div>
            <p className="mt-1 text-sm text-muted">{p.area || t('Area not set')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="green" icon={ShieldCheck}>{t('Documents checked by admin')}</Badge>
              {p.experienceYears > 0 && <Badge tone="slate" icon={Briefcase}>{t('{{n}} yrs experience', { n: p.experienceYears })}</Badge>}
              <Badge tone="slate" icon={Route}>{t('Travels up to {{km}} km', { km: p.serviceRadiusKm })}</Badge>
            </div>
            {p.bio && <p className="mt-4 text-sm leading-relaxed text-ink-2">{p.bio}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {p.categories.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-ink-2">
                  <CategoryIcon category={c} size="sm" className="!size-5 !rounded-md [&_svg]:!size-3" /> {categoryLabel(c)}
                </span>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardTitle
            icon={MessageSquareQuote} title={t('Reviews')}
            subtitle={rv?.rating?.count
              ? t(rv.rating.count === 1 ? '{{avg}} out of 5 from 1 completed job' : '{{avg}} out of 5 from {{count}} completed jobs', { avg: rv.rating.average.toFixed(1), count: rv.rating.count })
              : t('Only customers with a completed booking can review.')}
          />
          {!rv?.reviews?.length && <p className="rounded-2xl bg-surface-2 px-4 py-6 text-center text-sm text-muted">{t('No reviews yet.')}</p>}
          <ul className="space-y-4">
            {(rv?.reviews ?? []).map((r, i) => (
              <li key={r.id ?? i} className="flex gap-3">
                <Avatar name={r.customer} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{r.customer}</span>
                    <Stars value={r.rating} size="sm" />
                    <span className="text-xs text-muted">{new Date(r.createdAt).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </div>
                  {r.comment && <p className="mt-1 text-sm leading-relaxed text-ink-2">{r.comment}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="space-y-8 lg:sticky lg:top-24">
        <Step n={1} title={t('Choose a service')} done={Boolean(service)}>
          {p.services.length === 0 && <Alert tone="warning">{t('This provider has no services switched on right now.')}</Alert>}
          <div className="space-y-2">
            {p.services.map((s) => (
              <ServiceOption key={s.id} s={s} selected={s.id === serviceId} onSelect={() => { setServiceId(s.id); setSlot(null); }} />
            ))}
          </div>
        </Step>
        {service && (
          <Step n={2} title={t('Pick a time')} done={Boolean(slot)}>
            <SlotPicker key={service.id} serviceId={service.id} value={slot} onChange={setSlot} />
          </Step>
        )}
        {slot && service && (
          <Step n={3} title={t('Where should they come?')}>
            {!user && (
              <div className="rounded-2xl border border-line bg-surface-2 p-5 text-center">
                <LogIn className="mx-auto size-6 text-primary" aria-hidden />
                <p className="mt-2 text-sm font-semibold text-ink">{t('Log in to hold this slot')}</p>
                <p className="mt-1 text-xs text-muted">{t('Your choice is kept; you come straight back here.')}</p>
                <div className="mt-4 flex justify-center gap-2">
                  <ButtonLink to={`/login?next=${next}`}>{t('Log in')}</ButtonLink>
                  <ButtonLink to={`/register?next=${next}`} variant="secondary">{t('Create account')}</ButtonLink>
                </div>
              </div>
            )}
            {user && user.role !== 'customer' && (
              <Alert tone="info" title={t('Only customer accounts can book')}>{t('You are logged in as: {{role}}. Use a customer account to book a service.', { role: t(roleLabel(user.role)) })}</Alert>
            )}
            {user?.role === 'customer' && (
              <BookingForm service={service} slot={slot} location={initialPoint} onSlotChange={setSlot} />
            )}
          </Step>
        )}
        {!service && p.services.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-muted"><CalendarDays className="size-4" aria-hidden /> {t('Pick a service to see free times.')}</p>
        )}
        <p className="flex items-center gap-2 border-t border-line pt-4 text-xs text-muted">
          <MapPinned className="size-4" aria-hidden /> {t('Exact address is shared only after acceptance.')} <Wrench className="ml-auto size-4" aria-hidden />
          <Link to="/" className="font-semibold text-primary-ink hover:underline">{t('Other services')}</Link>
        </p>
      </Card>
    </div>
  );
}
