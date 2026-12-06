import {
  ArrowRight, BadgeIndianRupee, CalendarCheck2, ClipboardCheck, KeyRound, MessagesSquare, ReceiptText, Search, ShieldCheck, Wrench,
} from 'lucide-react';
import { CATEGORIES, categoryBlurb, categoryLabel } from '../../lib/format.js';
import { tk } from '../../lib/i18nText.js';
import { CategoryIcon } from '../brand.jsx';
import { ButtonLink } from '../ui.jsx';
import { useTranslation } from 'react-i18next';

export function SectionHeading({ eyebrow, title, subtitle, center = false }) {
  return (
    <div className={`mb-10 max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-ink">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{title}</h2>
      {subtitle && <p className="mt-3 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
    </div>
  );
}

export function CategoryGrid({ onPick }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
      {Object.keys(CATEGORIES).map((key, i) => (
        <button
          key={key} type="button" onClick={() => onPick(key)}
          style={{ animationDelay: `${i * 40}ms` }}
          className="group flex animate-fade-up flex-col items-start gap-4 rounded-3xl border border-line bg-surface p-4 text-left shadow-card transition duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lift sm:p-5"
        >
          <CategoryIcon category={key} className="transition group-hover:scale-110 group-hover:-rotate-6" />
          <span>
            <span className="block font-bold text-ink">{categoryLabel(key)}</span>
            <span className="mt-1 block text-xs leading-snug text-muted">{categoryBlurb(key)}</span>
          </span>
          <span className="mt-auto inline-flex items-center gap-1 text-xs font-bold text-primary-ink opacity-0 transition group-hover:opacity-100">
            {t('See who is free')} <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </button>
      ))}
    </div>
  );
}

const STEPS = [
  [Search, tk('Describe or pick'), tk('Type or say the problem in your own words, or pick a service. Set where you need it.')],
  [CalendarCheck2, tk('Choose a real slot'), tk('Providers are ranked by distance, rating, price, reliability and how soon they are free. The slot you book is held only for you.')],
  [KeyRound, tk('Share the start code'), tk('The worker begins only after you give the start code at your door, and finishes with a second code.')],
  [ReceiptText, tk('Pay and review'), tk('Pay online or in cash and get a PDF invoice. Problem comes back? Book a free warranty revisit.')],
];

export function HowItWorks() {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {STEPS.map(([Icon, title, text], i) => (
        <div key={title} className="relative rounded-3xl border border-line bg-surface p-6 shadow-card">
          <span className="absolute right-5 top-4 text-5xl font-extrabold text-surface-3">{i + 1}</span>
          <span className="grid size-12 place-items-center rounded-2xl bg-aurora text-white shadow-glow"><Icon className="size-6" aria-hidden /></span>
          <h3 className="mt-5 text-lg font-bold">{t(title)}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t(text)}</p>
        </div>
      ))}
    </div>
  );
}

const FEATURES = [
  [ShieldCheck, tk('Documents checked'), tk('An admin checks every provider\'s ID before they can be found. We say exactly that, nothing more.'), 'green'],
  [CalendarCheck2, tk('No double bookings'), tk('Each half-hour of a provider\'s day can belong to one booking only, even if two people tap at once.'), 'violet'],
  [BadgeIndianRupee, tk('Clear prices'), tk('Fixed, hourly, or a visit charge and a written quote you approve before any work starts.'), 'orange'],
  [MessagesSquare, tk('Chat in the app'), tk('Talk to your provider without sharing your number. Phone and exact address unlock only after they accept.'), 'blue'],
  [ClipboardCheck, tk('Code-checked visits'), tk('Start and finish codes record when the work really began and ended, which also settles hourly bills.'), 'violet'],
  [Wrench, tk('Warranty revisits'), tk('If the same problem returns within the warranty, the provider comes back for free.'), 'green'],
];

const TONE = {
  green: 'bg-success-soft text-success-ink', violet: 'bg-primary-soft text-primary-ink', orange: 'bg-accent-soft text-accent-ink', blue: 'bg-info-soft text-info-ink',
};

export function Features() {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {FEATURES.map(([Icon, title, text, tone]) => (
        <div key={title} className="flex gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
          <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${TONE[tone]}`}><Icon className="size-5" aria-hidden /></span>
          <div>
            <h3 className="font-bold">{t(title)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t(text)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProviderCta() {
  const { t } = useTranslation();
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-aurora p-8 text-white shadow-glow sm:p-12">
      <div className="absolute -right-24 -top-24 size-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="absolute -bottom-32 left-1/3 size-80 rounded-full bg-black/10 blur-3xl" aria-hidden />
      <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/80">{t('For skilled workers')}</p>
          <h2 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">{t('Get bookings near you, on your own hours.')}</h2>
          <p className="mt-3 max-w-xl text-white/85">
            {t('Set your services, prices and working hours. Customers book only the time you are free, and you see every request before you accept it.')}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
          <ButtonLink to="/register?role=provider" variant="white" size="lg" iconRight={ArrowRight}>{t('Join as a provider')}</ButtonLink>
          <ButtonLink to="/login" size="lg" className="border border-white/40 bg-white/10 text-white hover:bg-white/20">{t('I already have an account')}</ButtonLink>
        </div>
      </div>
    </div>
  );
}
