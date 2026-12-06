import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Monitor, Moon, Palette, Save, Sun, Trash2, UserRound } from 'lucide-react';
import { auth } from '../api/endpoints.js';
import { useAction } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTheme } from '../hooks/useTheme.jsx';
import { PasswordInput, StrengthMeter } from '../components/auth/AuthShell.jsx';
import {
  Alert, Avatar, Button, Card, CardTitle, Field, Input, Modal, PageHeader, Segmented, Select,
} from '../components/ui.jsx';
import { roleLabel } from '../components/layout/nav.js';
import { useTranslation } from 'react-i18next';
import { tk } from '../lib/i18nText.js';

const THEMES = [
  { value: 'light', label: tk('Light'), icon: Sun },
  { value: 'dark', label: tk('Dark'), icon: Moon },
  { value: 'system', label: tk('System'), icon: Monitor },
];

function ProfileCard() {
  const { t, i18n } = useTranslation();
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, email: user.email ?? '', language: user.language ?? 'en' });
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const changed = form.name.trim() !== user.name || form.email.trim() !== (user.email ?? '') || form.language !== (user.language ?? 'en');

  const save = (e) => {
    e.preventDefault();
    setSaved(false);
    run('profile', async () => {
      const body = {};
      if (form.name.trim() !== user.name) body.name = form.name.trim();
      if (form.email.trim() && form.email.trim() !== (user.email ?? '')) body.email = form.email.trim();
      if (form.language !== (user.language ?? 'en')) body.language = form.language;
      const res = await auth.updateMe(body);
      updateUser(res.user);
      if (body.language) i18n.changeLanguage(body.language);
      setSaved(true);
    });
  };

  return (
    <Card>
      <CardTitle icon={UserRound} title={t('Profile')} subtitle={t('Your name is shown to the other side of a booking.')} />
      <div className="mb-5 flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
        <Avatar name={user.name} size="lg" />
        <div>
          <p className="font-bold text-ink">{user.name}</p>
          <p className="text-sm text-muted">+91 {user.phone} · {t(roleLabel(user.role))}</p>
        </div>
      </div>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Full name')}><Input required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('Email')} hint={t('Used to reset a forgotten password.')}><Input type="email" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t('Language')} hint={t('Used for the app and your notifications.')}>
            <Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted">{t('Your mobile number is your login and cannot be changed here.')}</p>
        {error && <Alert tone="error">{t(error.message)}</Alert>}
        {saved && <Alert tone="success">{t('Saved.')}</Alert>}
        <Button type="submit" icon={Save} disabled={!changed} loading={busy === 'profile'}>{t('Save changes')}</Button>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    setDone(false);
    run('password', async () => {
      await auth.changePassword(form);
      setForm({ currentPassword: '', newPassword: '' });
      setDone(true);
    });
  };

  return (
    <Card>
      <CardTitle icon={KeyRound} title={t('Password')} subtitle={t('Changing it logs you out on every other device.')} />
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Current password')}><PasswordInput required autoComplete="current-password" maxLength={72} value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
          <Field label={t('New password')}>
            <PasswordInput required minLength={8} maxLength={72} autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
            <StrengthMeter password={form.newPassword} />
          </Field>
        </div>
        {error && <Alert tone="error">{t(error.message)}</Alert>}
        {done && <Alert tone="success">{t('Password changed. Other devices have been logged out.')}</Alert>}
        <Button type="submit" loading={busy === 'password'}>{t('Change password')}</Button>
      </form>
    </Card>
  );
}

function SessionsAndAccount() {
  const { t } = useTranslation();
  const { user, forget } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState(null);

  const logoutAll = () => run('all', async () => {
    await auth.logoutAll();
    forget();
    navigate('/login', { replace: true, state: { message: tk('You have been logged out on every device.') } });
  });

  const remove = async (e) => {
    e.preventDefault();
    setDeleteError(null);
    try {
      await auth.deleteAccount(password);
      forget();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err);
    }
  };

  return (
    <Card>
      <CardTitle icon={LogOut} title={t('Sessions and account')} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
        <div>
          <p className="font-semibold text-ink">{t('Log out everywhere')}</p>
          <p className="text-sm text-muted">{t('Ends every session, including this one. Use it if you lost a phone.')}</p>
        </div>
        <Button variant="secondary" icon={LogOut} loading={busy === 'all'} onClick={logoutAll}>{t('Log out everywhere')}</Button>
      </div>
      {error && <Alert tone="error" className="mt-3">{t(error.message)}</Alert>}
      {user.role !== 'admin' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-soft/40 p-4">
          <div>
            <p className="font-semibold text-danger-ink">{t('Delete account')}</p>
            <p className="text-sm text-muted">{t('Removes your name, phone and e-mail. Past bookings stay for the other party, shown as “Deleted user”.')}</p>
          </div>
          <Button variant="danger" icon={Trash2} onClick={() => { setPassword(''); setDeleteError(null); setConfirm(true); }}>{t('Delete account')}</Button>
        </div>
      )}
      <Modal
        open={confirm} onClose={() => setConfirm(false)} title={t('Delete your account?')}
        description={t('This cannot be undone. Open bookings and unpaid jobs must be finished first.')}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>{t('Keep my account')}</Button>
            <Button type="submit" form="delete-form" variant="danger-solid" icon={Trash2} disabled={!password}>{t('Delete for good')}</Button>
          </>
        )}
      >
        <form id="delete-form" onSubmit={remove} className="space-y-3">
          <Field label={t('Type your password to confirm')}>
            <PasswordInput required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {deleteError && <Alert tone="error">{t(deleteError.message)}</Alert>}
        </form>
      </Modal>
    </Card>
  );
}

export default function Settings() {
  const { t } = useTranslation();
  const { preference, choose } = useTheme();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow={t('Account')} title={t('Settings')} />
      <Card>
        <CardTitle icon={Palette} title={t('Appearance')} subtitle={t('System follows your phone or computer setting.')} />
        <Segmented options={THEMES.map((o) => ({ ...o, label: t(o.label) }))} value={preference} onChange={choose} label={t('Theme')} />
      </Card>
      <ProfileCard />
      <PasswordCard />
      <SessionsAndAccount />
    </div>
  );
}
