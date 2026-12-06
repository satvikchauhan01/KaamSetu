import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { House, UserPlus, Wrench } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { homeFor, safeNext } from '../lib/roles.js';
import AuthShell, { PasswordInput, PhoneInput, StrengthMeter } from '../components/auth/AuthShell.jsx';
import { Alert, Button, Field, Input } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';
import { tk } from '../lib/i18nText.js';

const ROLES = {
  customer: [House, tk('I need a service'), tk('Book trusted help at home')],
  provider: [Wrench, tk('I am a professional'), tk('Get bookings near you')],
};

export default function Register() {
  const { t } = useTranslation();
  const { user, ready, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    role: params.get('role') === 'provider' ? 'provider' : 'customer', name: '', phone: '', email: '', password: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const next = safeNext(params.get('next'));
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  if (ready && user && !busy) return <Navigate to={next ?? homeFor(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() || undefined };
      await register(body);
      navigate(form.role === 'provider' ? '/provider' : (next ?? homeFor(form.role)), { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const fieldErrors = error?.details?.fields ?? {};

  return (
    <AuthShell
      title={t('Create your account')}
      subtitle={t('It takes under a minute. No card needed.')}
      footer={<>{t('Already registered?')} <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-primary-ink hover:underline">{t('Log in')}</Link></>}
    >
      <div className="mb-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label={t('Account type')}>
        {Object.entries(ROLES).map(([role, [Icon, title, text]]) => {
          const active = form.role === role;
          return (
            <button
              key={role} type="button" role="radio" aria-checked={active} onClick={() => setForm({ ...form, role })}
              className={`rounded-2xl border p-4 text-left transition ${active ? 'border-primary bg-primary-soft/60 ring-4 ring-primary/10' : 'border-line hover:border-primary/40'}`}
            >
              <span className={`grid size-9 place-items-center rounded-xl ${active ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted'}`}><Icon className="size-5" aria-hidden /></span>
              <span className="mt-3 block text-sm font-bold text-ink">{t(title)}</span>
              <span className="mt-0.5 block text-xs text-muted">{t(text)}</span>
            </button>
          );
        })}
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('Full name')} error={fieldErrors.name?.[0] && t(fieldErrors.name[0])}>
          <Input required minLength={2} maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} placeholder={t('As on your ID')} />
        </Field>
        <Field label={t('Mobile number')} error={fieldErrors.phone?.[0] ? t(fieldErrors.phone[0]) : (error?.code === 'PHONE_TAKEN' ? t(error.message) : undefined)}>
          <PhoneInput required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label={t('Email')} optional hint={t('Needed only to reset a forgotten password.')} error={fieldErrors.email?.[0] ? t(fieldErrors.email[0]) : (error?.code === 'EMAIL_TAKEN' ? t(error.message) : undefined)}>
          <Input type="email" autoComplete="email" maxLength={120} value={form.email} onChange={set('email')} placeholder="you@example.com" />
        </Field>
        <Field label={t('Password')} error={fieldErrors.password?.[0] && t(fieldErrors.password[0])}>
          <PasswordInput required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} placeholder={t('At least 8 characters')} />
          <StrengthMeter password={form.password} />
        </Field>
        {error && !['PHONE_TAKEN', 'EMAIL_TAKEN'].includes(error.code) && <Alert tone="error">{t(error.message)}</Alert>}
        <Button type="submit" size="lg" variant="gradient" block loading={busy} icon={UserPlus}>
          {form.role === 'provider' ? t('Create provider account') : t('Create account')}
        </Button>
        <p className="text-center text-xs text-muted">
          {form.role === 'provider'
            ? t('Next you add your services and upload an ID. An admin checks it before customers can find you.')
            : t('We never show your number to a provider until they accept your booking.')}
        </p>
      </form>
    </AuthShell>
  );
}
