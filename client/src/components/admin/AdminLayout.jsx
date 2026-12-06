import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldHalf } from 'lucide-react';
import { ADMIN_NAV } from '../layout/nav.js';

const linkClass = ({ isActive }) => `flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition
  ${isActive ? 'bg-primary text-primary-fg shadow-glow' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'}`;

// Admin console frame: a sidebar on large screens, a scrolling tab row on small ones.
// The console is English only (ROADMAP Phase 9), so it switches the app to English.
export default function AdminLayout() {
  const { i18n } = useTranslation();
  useEffect(() => {
    if (i18n.language !== 'en') i18n.changeLanguage('en');
  }, [i18n, i18n.language]);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <div className="mb-3 hidden items-center gap-2 px-3 text-xs font-bold uppercase tracking-[0.14em] text-muted lg:flex">
          <ShieldHalf className="size-4" aria-hidden /> Admin console
        </div>
        <nav aria-label="Admin sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 no-scrollbar lg:flex-col lg:overflow-visible">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={linkClass}>
              <Icon className="size-4" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
