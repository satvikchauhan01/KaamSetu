import { useEffect, useState } from 'react';
import { Check, MapPinned, Save, UserRound } from 'lucide-react';
import { providers } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { CategoryIcon } from '../../components/brand.jsx';
import DocumentsCard from '../../components/provider/DocumentsCard.jsx';
import { Alert, Button, Card, CardTitle, ErrorText, Field, Input, PageHeader, SkeletonCards, Switch, Textarea } from '../../components/ui.jsx';
import MapPicker from '../../components/LazyMapPicker.jsx';
import { CATEGORIES } from '../../lib/format.js';
import { useTranslation } from 'react-i18next';

const MAX_CATEGORIES = 5;

export default function Profile() {
  const { t } = useTranslation();
  const { data, error, loading, setData, reload } = useAsync(() => providers.me(), []);
  const { busy, error: saveError, run } = useAction();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data && !form) {
      setForm({
        bio: data.bio ?? '', categories: data.categories, experienceYears: data.experienceYears,
        area: data.area ?? '', serviceRadiusKm: data.serviceRadiusKm, location: data.location, active: data.active,
      });
    }
  }, [data, form]);

  if (loading) return <SkeletonCards count={2} className="space-y-4" />;
  if (error) return <ErrorText error={error} onRetry={reload} />;
  if (!form) return null;

  const edit = (patch) => { setSaved(false); setForm({ ...form, ...patch }); };
  const toggleCategory = (key) => edit({
    categories: form.categories.includes(key) ? form.categories.filter((c) => c !== key) : [...form.categories, key],
  });

  const save = (e) => {
    e.preventDefault();
    setSaved(false);
    run('save', async () => {
      const body = { ...form, bio: form.bio.trim(), area: form.area.trim(), experienceYears: Number(form.experienceYears), serviceRadiusKm: Number(form.serviceRadiusKm) };
      if (!body.location) delete body.location;
      if (body.categories.length === 0) delete body.categories;
      setData(await providers.updateMe(body));
      setSaved(true);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('Provider')} title={t('Your profile')} subtitle={t('This is what customers see when they find you.')} />
      <form onSubmit={save} className="space-y-6">
        <Card className="space-y-6">
          <CardTitle icon={UserRound} title={t('About your work')} />
          <Field as="div" role="group" aria-label={t('Services you offer (up to {{max}})', { max: MAX_CATEGORIES })} label={t('Services you offer (up to {{max}})', { max: MAX_CATEGORIES })}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {Object.entries(CATEGORIES).map(([key, c]) => {
                const on = form.categories.includes(key);
                return (
                  <button
                    key={key} type="button" aria-pressed={on} onClick={() => toggleCategory(key)} disabled={!on && form.categories.length >= MAX_CATEGORIES}
                    className={`relative flex items-center gap-2 rounded-2xl border p-2.5 text-left text-sm font-semibold transition disabled:opacity-40
                      ${on ? 'border-primary bg-primary-soft text-primary-ink ring-2 ring-primary/20' : 'border-line text-ink-2 hover:border-primary/40'}`}
                  >
                    <CategoryIcon category={key} size="sm" /> <span className="truncate">{t(c.label)}</span>
                    {on && <Check className="absolute right-2 top-2 size-3.5" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Years of experience')}>
              <Input type="number" min="0" max="50" value={form.experienceYears} onChange={(e) => edit({ experienceYears: e.target.value })} />
            </Field>
            <Field label={t('Area name')} hint={t('For example: Kothrud, Pune')}>
              <Input maxLength={120} value={form.area} onChange={(e) => edit({ area: e.target.value })} />
            </Field>
          </div>
          <Field label={t('About you')} optional>
            <Textarea maxLength={500} rows={4} value={form.bio} onChange={(e) => edit({ bio: e.target.value })} placeholder={t('What you are good at, languages you speak...')} />
          </Field>
        </Card>

        <Card className="space-y-5">
          <CardTitle icon={MapPinned} title={t('Where you work')} subtitle={t('Customers see only your area name and distance, never this exact point.')} />
          <Field label={<span className="flex w-full justify-between"><span>{t('How far you travel')}</span><span className="text-primary-ink">{t('{{km}} km', { km: form.serviceRadiusKm })}</span></span>}>
            <input type="range" min="1" max="25" value={form.serviceRadiusKm} className="w-full accent-[var(--color-primary)]" onChange={(e) => edit({ serviceRadiusKm: Number(e.target.value) })} />
          </Field>
          <MapPicker value={form.location} radiusKm={form.serviceRadiusKm} onChange={(location) => edit({ location })} />
          <div className="rounded-2xl border border-line p-4">
            <Switch checked={form.active} onChange={(active) => edit({ active })} label={t('Accepting new bookings')} description={t('Turn off to pause. Existing bookings stay.')} />
          </div>
        </Card>

        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/90 p-3 shadow-lift backdrop-blur md:bottom-4">
          <Button type="submit" icon={Save} loading={busy === 'save'}>{t('Save profile')}</Button>
          {saveError && <span className="text-sm font-medium text-danger-ink">{t(saveError.message)}</span>}
          {saved && <span className="text-sm font-medium text-success-ink">{t('Profile saved.')}</span>}
        </div>
      </form>
      {saveError?.code === 'CATEGORY_IN_USE' && <Alert tone="warning">{t('Turn off the services in that category first, then remove it.')}</Alert>}
      <DocumentsCard verification={data.verification} onStatus={(status) => setData({ ...data, verification: { ...data.verification, status } })} />
    </div>
  );
}
