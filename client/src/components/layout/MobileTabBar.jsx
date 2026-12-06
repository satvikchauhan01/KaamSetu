import { NavLink } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { NAV } from './nav.js';
import { useTranslation } from 'react-i18next';

// App-style bottom navigation on phones for customers and providers.
export default function MobileTabBar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user || user.role === 'admin') return null;
  const items = user.role === 'customer'
    ? [...NAV.customer, { to: '/settings', label: 'Settings', icon: Settings }]
    : NAV.provider;

  return (
    <nav aria-label={t('Quick navigation')} className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1">
        {items.map((l) => (
          <NavLink
            key={l.to} to={l.to} end={l.end ?? l.to === '/'}
            className={({ isActive }) => `flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-semibold transition
              ${isActive ? 'text-primary-ink' : 'text-muted hover:text-ink'}`}
          >
            {({ isActive }) => (
              <>
                <span className={`grid h-7 w-12 place-items-center rounded-full transition ${isActive ? 'bg-primary-soft' : ''}`}>
                  <l.icon className="size-[18px]" aria-hidden />
                </span>
                <span className="max-w-full truncate">{t(l.label)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
