import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { Avatar } from '../ui.jsx';
import { NAV, roleLabel } from './nav.js';
import { useTranslation } from 'react-i18next';

export default function UserMenu() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onLogout = async () => {
    setOpen(false);
    // Leave the protected page first, so its guard does not send us to /login?next=...
    navigate('/', { replace: true });
    await logout();
  };

  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-2 transition hover:bg-surface-2 hover:text-ink';
  // The most used page for the role (bookings, jobs or the admin console), one click from the menu.
  const shortcut = NAV[user.role][1] ?? NAV[user.role][0];

  return (
    <div className="relative" ref={box}>
      <button
        type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label={t('Account menu for {{name}}', { name: user.name })}
        className="flex items-center gap-2 rounded-2xl p-1 pr-2 transition hover:bg-surface-2"
      >
        <Avatar name={user.name} size="sm" />
        <span className="hidden max-w-32 truncate text-sm font-semibold text-ink lg:block">{user.name.split(' ')[0]}</span>
        <ChevronDown className={`hidden size-4 text-muted transition lg:block ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 origin-top-right animate-pop rounded-2xl border border-line bg-surface p-2 shadow-lift">
          <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
            <Avatar name={user.name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{user.name}</p>
              <p className="text-xs text-muted">{t(roleLabel(user.role))} · +91 {user.phone}</p>
            </div>
          </div>
          <div className="mt-2 space-y-0.5 md:hidden">
            {NAV[user.role].map((l) => (
              <Link key={l.to} to={l.to} className={item} onClick={() => setOpen(false)} role="menuitem">
                <l.icon className="size-4" aria-hidden /> {t(l.label)}
              </Link>
            ))}
          </div>
          <div className="mt-2 space-y-0.5 border-t border-line pt-2">
            <Link to={shortcut.to} className={`${item} hidden md:flex`} onClick={() => setOpen(false)} role="menuitem">
              <shortcut.icon className="size-4" aria-hidden /> {t(shortcut.label)}
            </Link>
            <Link to="/settings" className={item} onClick={() => setOpen(false)} role="menuitem">
              <Settings className="size-4" aria-hidden /> {t('Settings')}
            </Link>
            <button type="button" onClick={onLogout} className={`${item} text-danger-ink hover:bg-danger-soft hover:text-danger-ink`} role="menuitem">
              <LogOut className="size-4" aria-hidden /> {t('Log out')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
