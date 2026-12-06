import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { homeFor, safeNext } from '../lib/roles.js';
import AuthShell, { PasswordInput, PhoneInput } from '../components/auth/AuthShell.jsx';
import { Alert, Button, Field } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';
import { tk } from '../lib/i18nText.js';

// Seeded accounts from `npm run seed` (password demo1234). Shown only in the dev
// build, so a presenter can switch roles quickly; never in production.
const DEMO = [[tk('Customer'), '9000000002'], [tk('Provider'), '9000000100'], [tk('Admin'), '9000000001']];

export default function Login() {
  const { t } = useTranslation();
  const { user, ready, login, expired } = useAuth();
  const navigate = useNavigate();
  const here = useLocation();
  const [params] = useSearchParams();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const next = safeNext(params.get('next'));

  // Already logged in (back button, old tab): go where they would land (EC-47).
  if (ready && user && !busy) return <Navigate to={next ?? homeFor(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const me = await login(phone.trim(), password);
      navigate(next ?? homeFor(me?.role), { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t('Welcome back')}
      subtitle={t('Log in with your mobile number.')}
      footer={<>{t('New to KaamSetu?')} <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-primary-ink hover:underline">{t('Create an account')}</Link></>}
    >
      {expired && <Alert tone="warning" className="mb-5" title={t('Your session ended')}>{t('Please log in again to continue.')}</Alert>}
      {here.state?.message && <Alert tone="success" className="mb-5">{t(here.state.message)}</Alert>}
      <form onSubmit={submit} className="space-y-5">
        <Field label={t('Mobile number')}>
          <PhoneInput required autoFocus value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label={<span className="flex w-full justify-between"><span>{t('Password')}</span><Link to="/forgot-password" className="text-xs font-semibold text-primary-ink hover:underline">{t('Forgot password?')}</Link></span>}>
          <PasswordInput autoComplete="current-password" required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <Alert tone="error">{t(error.message)}</Alert>}
        <Button type="submit" size="lg" variant="gradient" block loading={busy} icon={LogIn}>{t('Log in')}</Button>
      </form>
      {import.meta.env.DEV && (
        <div className="mt-6 rounded-2xl border border-dashed border-line-strong p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t('Demo accounts (dev only) · password demo1234')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO.map(([role, number]) => (
              <button key={role} type="button" onClick={() => { setPhone(number); setPassword('demo1234'); }}
                className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-semibold text-ink-2 hover:border-primary/40 hover:text-ink">
                {t(role)}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
