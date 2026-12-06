import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, MailCheck, Send } from 'lucide-react';
import { auth } from '../api/endpoints.js';
import { useAuth } from '../hooks/useAuth.jsx';
import AuthShell, { PasswordInput, PhoneInput, StrengthMeter } from '../components/auth/AuthShell.jsx';
import { Alert, Button, ButtonLink, Field } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';

function BackToLogin() {
  const { t } = useTranslation();
  return <Link to="/login" className="font-semibold text-primary-ink hover:underline">{t('Back to log in')}</Link>;
}

// Step 1: ask for a link. The answer is the same for every number, so this page
// cannot be used to find out who is registered (EC-05).
export function ForgotPassword() {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await auth.forgotPassword(phone.trim());
      setSent(res.message);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('Forgot your password?')} subtitle={t('We send a reset link to the e-mail address on your account.')} footer={<BackToLogin />}>
      {sent ? (
        <div className="rounded-2xl bg-success-soft p-6 text-center text-success-ink">
          <MailCheck className="mx-auto size-8" aria-hidden />
          <p className="mt-3 font-semibold">{t(sent)}</p>
          <p className="mt-1 text-sm opacity-90">{t('The link works once, for 30 minutes. No e-mail on your account? Contact support to reset it.')}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <Field label={t('Mobile number')}>
            <PhoneInput required autoFocus value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          </Field>
          {error && <Alert tone="error">{t(error.message)}</Alert>}
          <Button type="submit" size="lg" variant="gradient" block loading={busy} icon={Send}>{t('Send reset link')}</Button>
        </form>
      )}
    </AuthShell>
  );
}

// Step 2: the link from the e-mail lands here with ?token=...
export function ResetPassword() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { forget } = useAuth();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e) => {
    e.preventDefault();
    if (mismatch) return;
    setBusy(true);
    setError(null);
    try {
      const res = await auth.resetPassword({ token, newPassword: password });
      forget(); // every session ended on the server
      navigate('/login', { replace: true, state: { message: res.message } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthShell title={t('This link is not complete')} footer={<BackToLogin />}>
        <Alert tone="warning">{t('Open the link exactly as it appears in the e-mail, or ask for a new one.')}</Alert>
        <ButtonLink to="/forgot-password" className="mt-5" block>{t('Ask for a new link')}</ButtonLink>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('Choose a new password')} subtitle={t('You will be logged out on every device.')} footer={<BackToLogin />}>
      <form onSubmit={submit} className="space-y-5">
        <Field label={t('New password')}>
          <PasswordInput required autoFocus minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <StrengthMeter password={password} />
        </Field>
        <Field label={t('Type it again')} error={mismatch ? t('The two passwords do not match.') : undefined}>
          <PasswordInput required minLength={8} maxLength={72} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        {error && (
          <Alert tone="error" action={error.code === 'RESET_TOKEN_INVALID' && <Link to="/forgot-password" className="text-xs font-semibold underline">{t('New link')}</Link>}>
            {t(error.message)}
          </Alert>
        )}
        <Button type="submit" size="lg" variant="gradient" block loading={busy} disabled={mismatch} icon={KeyRound}>{t('Save new password')}</Button>
      </form>
    </AuthShell>
  );
}
