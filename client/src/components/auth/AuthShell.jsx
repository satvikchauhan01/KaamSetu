import { useState } from 'react';
import { CalendarCheck2, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { Logo } from '../brand.jsx';
import { Input } from '../ui.jsx';
import { passwordStrength } from '../../lib/password.js';
import { useTranslation } from 'react-i18next';
import { tk } from '../../lib/i18nText.js';

const POINTS = [
  [ShieldCheck, tk('Documents checked by admin'), tk('Every provider\'s ID is checked before they can be booked.')],
  [CalendarCheck2, tk('Real free slots only'), tk('A slot you book is held for you; nobody else can take it.')],
  [KeyRound, tk('Code-checked visits'), tk('Work starts and ends with codes only you can share.')],
];

// Split layout for the login and sign-up pages: brand panel on the left (large
// screens), form on the right.
export default function AuthShell({ title, subtitle, children, footer }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-line bg-surface shadow-lift lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-aurora p-10 text-white lg:flex lg:flex-col">
        <div className="absolute -right-20 -top-20 size-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="absolute -bottom-24 -left-10 size-72 rounded-full bg-black/10 blur-3xl" aria-hidden />
        <div className="relative [&_span]:!text-white">
          <Logo />
        </div>
        <h2 className="relative mt-12 text-3xl font-extrabold leading-tight text-white">{t('Home services you can actually trust.')}</h2>
        <ul className="relative mt-8 space-y-5">
          {POINTS.map(([Icon, title, text]) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><Icon className="size-5" aria-hidden /></span>
              <span>
                <span className="block font-bold">{t(title)}</span>
                <span className="block text-sm text-white/80">{t(text)}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>
      <div className="p-6 sm:p-10">
        <div className="mb-8 animate-fade-up">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
        </div>
        {children}
        {footer && <div className="mt-8 border-t border-line pt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}

export function PasswordInput(props) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <Input type={show ? 'text' : 'password'} className="pr-11" {...props} />
      <button
        type="button" onClick={() => setShow(!show)} aria-label={show ? t('Hide password') : t('Show password')}
        className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </span>
  );
}

const BAR = ['', 'bg-danger', 'bg-warning', 'bg-info', 'bg-success'];

export function StrengthMeter({ password }) {
  const { t } = useTranslation();
  const { score, label } = passwordStrength(password);
  if (!score) return null;
  return (
    <div className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full transition ${n <= score ? BAR[score] : 'bg-surface-3'}`} />)}
      </div>
      <span className="w-24 text-right text-xs font-semibold text-muted">{t(label)}</span>
    </div>
  );
}

export function PhoneInput(props) {
  const { t } = useTranslation();
  return (
    <span className="relative block">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 border-r border-line pr-2.5 text-sm font-semibold text-muted">+91</span>
      <Input
        type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10}
        title={t('A 10-digit Indian mobile number')} placeholder="98765 43210" className="pl-16 tracking-wide" {...props}
      />
    </span>
  );
}
