import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { Logo, ThemeToggle } from '../brand.jsx';
import LanguageToggle from './LanguageToggle.jsx';
import NotificationBell from '../NotificationBell.jsx';
import { ButtonLink, IconButton } from '../ui.jsx';
import UserMenu from './UserMenu.jsx';
import { NAV } from './nav.js';
import { useTranslation } from 'react-i18next';

export default function Header() {
  const { t } = useTranslation();
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const links = NAV[user?.role ?? 'guest'];

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-30 transition-all ${scrolled ? 'glass border-b border-line shadow-card' : 'border-b border-transparent bg-transparent'}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Logo />
        <nav className="ml-6 hidden flex-1 items-center gap-1 md:flex" aria-label={t('Main')}>
          {links.map((l) => (
            <NavLink
              key={l.to} to={l.to} end={l.end ?? l.to === '/'}
              className={({ isActive }) => `inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition
                ${isActive ? 'bg-primary-soft text-primary-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'}`}
            >
              <l.icon className="size-4" aria-hidden /> {t(l.label)}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {user?.role !== 'admin' && <LanguageToggle />}
          <ThemeToggle />
          {user && <NotificationBell />}
          {user && <UserMenu />}
          {ready && !user && (
            <>
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <ButtonLink to="/login" variant="ghost">{t('Log in')}</ButtonLink>
                <ButtonLink to="/register" variant="primary">{t('Sign up')}</ButtonLink>
              </span>
              <span className="sm:hidden">
                <IconButton icon={open ? X : Menu} label={t('Menu')} onClick={() => setOpen(!open)} aria-expanded={open} />
              </span>
            </>
          )}
        </div>
      </div>
      {open && !user && (
        <div className="glass animate-fade-in border-t border-line px-4 py-4 sm:hidden">
          <div className="grid grid-cols-2 gap-2">
            <ButtonLink to="/login" variant="secondary" block>{t('Log in')}</ButtonLink>
            <ButtonLink to="/register" variant="primary" block>{t('Sign up')}</ButtonLink>
          </div>
          <ButtonLink to="/register?role=provider" variant="ghost" block className="mt-2">{t('Join as a service provider')}</ButtonLink>
        </div>
      )}
    </header>
  );
}
