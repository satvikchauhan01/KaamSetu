import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { categoryLabel } from '../../lib/format.js';
import { Logo } from '../brand.jsx';
import { useTranslation } from 'react-i18next';

const POPULAR = ['electrician', 'plumber', 'ac_repair', 'home_cleaning', 'pest_control'];

export default function Footer() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const heading = 'mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted';
  const link = 'text-sm text-ink-2 transition hover:text-primary-ink';
  return (
    <footer className="mt-16 border-t border-line bg-surface/60 pb-24 md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            {t('Book local electricians, plumbers, cleaners and more by the slot. Every listed provider has had their documents checked by our admin team, and every job starts and ends with a one-time code.')}
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1.5 text-xs font-semibold text-success-ink">
            <ShieldCheck className="size-3.5" aria-hidden /> {t('Documents checked by admin')}
          </p>
        </div>
        <div>
          <p className={heading}>{t('Popular services')}</p>
          <ul className="space-y-2">
            {POPULAR.map((key) => (
              <li key={key}><Link className={link} to={`/?category=${key}`}>{categoryLabel(key)}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <p className={heading}>{user ? t('Your account') : t('Get started')}</p>
          <ul className="space-y-2">
            {!user && <li><Link className={link} to="/register">{t('Create an account')}</Link></li>}
            {!user && <li><Link className={link} to="/register?role=provider">{t('Join as a provider')}</Link></li>}
            {!user && <li><Link className={link} to="/login">{t('Log in')}</Link></li>}
            {user?.role === 'customer' && <li><Link className={link} to="/bookings">{t('My bookings')}</Link></li>}
            {user?.role === 'provider' && <li><Link className={link} to="/provider">{t('Dashboard')}</Link></li>}
            {user?.role === 'admin' && <li><Link className={link} to="/admin">Admin console</Link></li>}
            {user && <li><Link className={link} to="/settings">{t('Settings')}</Link></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:px-6">
          <span>© {new Date().getFullYear()} KaamSetu. {t('A final-year project.')}</span>
          <span>{t('Map data © OpenStreetMap contributors')}</span>
        </div>
      </div>
    </footer>
  );
}
