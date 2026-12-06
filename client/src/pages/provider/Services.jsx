import { useState } from 'react';
import { Clock3, Pencil, Plus, Power, ShieldCheck, Wrench } from 'lucide-react';
import { providers } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { CategoryIcon } from '../../components/brand.jsx';
import {
  Alert, Badge, Button, ButtonLink, Card, EmptyState, ErrorText, Field, Input, Modal, PageHeader, Select, SkeletonCards, Textarea,
} from '../../components/ui.jsx';
import { categoryLabel, durationLabel, priceLabel } from '../../lib/format.js';
import { tk } from '../../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const MODELS = {
  FIXED: tk('Fixed price for the job'),
  HOURLY: tk('Price per hour'),
  INSPECTION: tk('Visit charge, then a quote'),
};

const blank = (category) => ({
  category, title: '', description: '', pricingModel: 'FIXED', rupees: '', visitRupees: '', durationMinutes: 60, warrantyDays: 7,
});

const toForm = (s) => ({
  ...s, description: s.description ?? '', rupees: s.pricePaise ? s.pricePaise / 100 : '', visitRupees: s.visitChargePaise ? s.visitChargePaise / 100 : '',
});

function toBody(f) {
  const body = {
    category: f.category, title: f.title.trim(), description: f.description?.trim() || undefined,
    pricingModel: f.pricingModel, durationMinutes: Number(f.durationMinutes), warrantyDays: Number(f.warrantyDays),
  };
  if (f.pricingModel === 'INSPECTION') {
    body.visitChargePaise = Math.round(Number(f.visitRupees || 0) * 100);
    body.pricePaise = 0;
  } else {
    body.pricePaise = Math.round(Number(f.rupees) * 100);
    body.visitChargePaise = 0;
  }
  return body;
}

export default function Services() {
  const { t } = useTranslation();
  const { data, error, loading, setData, reload } = useAsync(() => providers.me(), []);
  const { busy, error: saveError, run, clearError } = useAction();
  const [form, setForm] = useState(null);

  if (loading) return <SkeletonCards count={4} />;
  if (error) return <ErrorText error={error} onRetry={reload} />;
  const { categories, services } = data;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const open = (f) => { clearError(); setForm(f); };

  const save = (e) => {
    e.preventDefault();
    run('save', async () => {
      if (form.id) await providers.updateService(form.id, toBody(form));
      else await providers.createService(toBody(form));
      setData(await providers.me());
      setForm(null);
    });
  };

  const toggle = (s) => run(s.id, async () => {
    if (s.active) await providers.removeService(s.id);
    else await providers.updateService(s.id, { active: true });
    setData(await providers.me());
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('Provider')}
        title={t('Your services')}
        subtitle={t('What you offer and how you charge. A booked price never changes, even if you edit the service later.')}
        action={categories.length > 0 && <Button icon={Plus} onClick={() => open(blank(categories[0]))}>{t('Add a service')}</Button>}
      />
      {categories.length === 0 && (
        <Alert tone="warning" title={t('Choose your categories first')} action={<ButtonLink to="/provider/profile" size="sm" variant="secondary">{t('Open profile')}</ButtonLink>}>
          {t('Services belong to one of the categories on your profile.')}
        </Alert>
      )}
      {saveError && !form && <Alert tone="error">{t(saveError.message)}</Alert>}

      {services.length === 0 && (
        <EmptyState icon={Wrench} title={t('No services yet')} action={categories.length > 0 && <Button icon={Plus} onClick={() => open(blank(categories[0]))}>{t('Add your first service')}</Button>}>
          {t('Add one so customers can book you.')}
        </EmptyState>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {services.map((s) => (
          <Card key={s.id} className={`flex flex-col ${s.active ? '' : 'opacity-60'}`}>
            <div className="flex items-start gap-4">
              <CategoryIcon category={s.category} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-ink">{s.title}</p>
                  <span className="max-w-[55%] shrink-0 text-right text-base font-extrabold leading-tight sm:text-lg">{priceLabel(s)}</span>
                </div>
                <p className="text-sm text-muted">{categoryLabel(s.category)} · {t(MODELS[s.pricingModel])}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge icon={Clock3}>{durationLabel(s.durationMinutes)}</Badge>
                  {s.warrantyDays > 0 && <Badge tone="green" icon={ShieldCheck}>{t('{{days}}-day warranty', { days: s.warrantyDays })}</Badge>}
                  {!s.active && <Badge tone="red">{t('Turned off')}</Badge>}
                </div>
                {s.description && <p className="mt-2 text-sm text-ink-2">{s.description}</p>}
              </div>
            </div>
            <div className="mt-4 flex gap-2 border-t border-line pt-4">
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => open(toForm(s))}>{t('Edit')}</Button>
              <Button variant={s.active ? 'ghost' : 'soft'} size="sm" icon={Power} loading={busy === s.id} onClick={() => toggle(s)}>
                {s.active ? t('Turn off') : t('Turn on')}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(form)} onClose={() => setForm(null)} size="lg"
        title={form?.id ? t('Edit service') : t('New service')}
        description={t('Customers see the title, price, time needed and warranty.')}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setForm(null)}>{t('Cancel')}</Button>
            <Button type="submit" form="service-form" loading={busy === 'save'}>{t('Save service')}</Button>
          </>
        )}
      >
        {form && (
          <form id="service-form" onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Category')}>
                <Select value={form.category} onChange={set('category')}>
                  {categories.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                </Select>
              </Field>
              <Field label={t('Title')}><Input required minLength={3} maxLength={80} value={form.title} onChange={set('title')} placeholder={t('e.g. Ceiling fan installation')} /></Field>
              <Field label={t('How you charge')}>
                <Select value={form.pricingModel} onChange={set('pricingModel')}>
                  {Object.entries(MODELS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                </Select>
              </Field>
              {form.pricingModel === 'INSPECTION'
                ? <Field label={t('Visit charge (₹)')} hint={t('Paid even if the customer rejects your quote. Can be 0.')}><Input type="number" min="0" max="100000" required value={form.visitRupees} onChange={set('visitRupees')} /></Field>
                : <Field label={form.pricingModel === 'HOURLY' ? t('Price per hour (₹)') : t('Price (₹)')}><Input type="number" min="1" max="100000" required value={form.rupees} onChange={set('rupees')} /></Field>}
              <Field label={t('Usual duration')}>
                <Select value={form.durationMinutes} onChange={set('durationMinutes')}>
                  {[30, 60, 90, 120, 180, 240, 300, 360, 480].map((m) => <option key={m} value={m}>{durationLabel(m)}</option>)}
                </Select>
              </Field>
              <Field label={t('Warranty (days)')} hint={t('0 for no warranty, up to 90.')}><Input type="number" min="0" max="90" required value={form.warrantyDays} onChange={set('warrantyDays')} /></Field>
            </div>
            <Field label={t('Description')} optional><Textarea maxLength={300} value={form.description} onChange={set('description')} /></Field>
            {saveError && <Alert tone="error">{t(saveError.message)}</Alert>}
          </form>
        )}
      </Modal>
    </div>
  );
}
