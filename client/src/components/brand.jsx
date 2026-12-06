import { Link } from 'react-router-dom';
import { AirVent, Bug, Droplets, GlassWater, Hammer, Moon, PaintRoller, Scissors, Sparkles, Sun, WashingMachine, Zap } from 'lucide-react';
import { useTheme } from '../hooks/useTheme.jsx';
import { useTranslation } from 'react-i18next';

// The mark: two pillars joined by an arch, a "setu" (bridge) between a customer and a worker.
export function LogoMark({ className = 'size-9' }) {
  return (
    <span className={`grid place-items-center rounded-xl bg-aurora text-white shadow-glow ${className}`} aria-hidden>
      <svg viewBox="0 0 32 32" className="size-[62%]" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 24V14M27 24V14" />
        <path d="M5 14c3.5-6 18.5-6 22 0" />
        <path d="M3 24h26" />
        <path d="M11 24v-5M16 24v-6.5M21 24v-5" strokeWidth="2.4" />
      </svg>
    </span>
  );
}

export function Logo({ to = '/', compact = false }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label={t('KaamSetu home')}>
      <LogoMark />
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-tight text-ink">
          Kaam<span className="text-aurora">Setu</span>
        </span>
      )}
    </Link>
  );
}

// The light / dark switch in the header: a sliding knob with a sun and a moon.
export function ThemeToggle({ className = '' }) {
  const { t } = useTranslation();
  const { resolved, toggle } = useTheme();
  const dark = resolved === 'dark';
  return (
    <button
      type="button" role="switch" aria-checked={dark} onClick={toggle}
      aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')} title={dark ? t('Light mode') : t('Dark mode')}
      className={`relative inline-flex h-9 w-[68px] shrink-0 items-center rounded-full border border-line bg-surface-2 p-1 transition hover:border-line-strong ${className}`}
    >
      <Sun className={`absolute left-2 size-4 transition ${dark ? 'text-muted' : 'opacity-0'}`} aria-hidden />
      <Moon className={`absolute right-2 size-4 transition ${dark ? 'opacity-0' : 'text-muted'}`} aria-hidden />
      <span className={`grid size-7 place-items-center rounded-full shadow-md transition-transform duration-300 ${dark ? 'translate-x-[30px] bg-brand-500 text-white' : 'translate-x-0 bg-white text-amber-500'}`}>
        {dark ? <Moon className="size-4" aria-hidden /> : <Sun className="size-4" aria-hidden />}
      </span>
    </button>
  );
}

export const CATEGORY_STYLE = {
  electrician: { Icon: Zap, gradient: 'from-amber-400 to-orange-500', text: 'text-amber-600 dark:text-amber-300' },
  plumber: { Icon: Droplets, gradient: 'from-sky-400 to-blue-600', text: 'text-sky-600 dark:text-sky-300' },
  carpenter: { Icon: Hammer, gradient: 'from-orange-400 to-amber-700', text: 'text-orange-700 dark:text-orange-300' },
  ac_repair: { Icon: AirVent, gradient: 'from-cyan-400 to-sky-600', text: 'text-cyan-600 dark:text-cyan-300' },
  appliance_repair: { Icon: WashingMachine, gradient: 'from-violet-400 to-indigo-600', text: 'text-violet-600 dark:text-violet-300' },
  painter: { Icon: PaintRoller, gradient: 'from-pink-400 to-rose-600', text: 'text-rose-600 dark:text-rose-300' },
  home_cleaning: { Icon: Sparkles, gradient: 'from-emerald-400 to-teal-600', text: 'text-emerald-600 dark:text-emerald-300' },
  pest_control: { Icon: Bug, gradient: 'from-lime-500 to-green-700', text: 'text-green-700 dark:text-lime-300' },
  salon_at_home: { Icon: Scissors, gradient: 'from-fuchsia-400 to-purple-600', text: 'text-fuchsia-600 dark:text-fuchsia-300' },
  ro_service: { Icon: GlassWater, gradient: 'from-blue-400 to-cyan-600', text: 'text-blue-600 dark:text-blue-300' },
};

const TILE = { sm: ['size-8 rounded-lg', 'size-4'], md: ['size-12 rounded-2xl', 'size-6'], lg: ['size-16 rounded-3xl', 'size-8'] };

export function CategoryIcon({ category, size = 'md', className = '' }) {
  const style = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.appliance_repair;
  const [box, icon] = TILE[size];
  return (
    <span className={`grid shrink-0 place-items-center bg-gradient-to-br text-white shadow-md ${style.gradient} ${box} ${className}`} aria-hidden>
      <style.Icon className={icon} />
    </span>
  );
}
