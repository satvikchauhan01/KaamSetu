import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLocationChoice } from '../hooks/useLocationChoice.js';
import { CATEGORIES } from '../lib/format.js';
import LocationDialog from '../components/LocationDialog.jsx';
import ProblemBox from '../components/home/ProblemBox.jsx';
import HeroArt from '../components/home/HeroArt.jsx';
import { CategoryGrid, Features, HowItWorks, ProviderCta, SectionHeading } from '../components/home/Sections.jsx';
import { useTranslation } from 'react-i18next';

const searchUrl = (category, { lat, lng }) => `/search?category=${category}&lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`;

export default function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const loc = useLocationChoice();
  const [dialog, setDialog] = useState({ open: false, category: null });

  // A category waits for a location when none is set yet; it continues once one is chosen.
  const go = (category) => {
    if (loc.location) navigate(searchUrl(category, loc.location));
    else setDialog({ open: true, category });
  };

  // Links such as /?category=plumber (footer, shared links) start the same flow.
  useEffect(() => {
    const category = params.get('category');
    if (category && CATEGORIES[category]) {
      setParams({}, { replace: true });
      go(category);
    }
  }, [params]);

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-mesh" aria-hidden />
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_70%_60%_at_40%_0%,black,transparent)]" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.2fr_0.8fr] lg:pb-28 lg:pt-16">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-xs font-semibold text-ink-2 shadow-card">
              <ShieldCheck className="size-4 text-success" aria-hidden /> {t('Documents checked by admin · Code-checked visits')}
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-[64px]">
              {t('Trusted help at home,')} <span className="text-aurora">{t('booked in minutes.')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              {t('Tell us what is wrong in your own words. We find verified electricians, plumbers, cleaners and more near you, and show only the slots they are really free.')}
            </p>
            <div className="mt-8 max-w-2xl">
              <ProblemBox onCategory={go} />
            </div>
            <button
              type="button" onClick={() => setDialog({ open: true, category: null })}
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1.5 pl-2 pr-3 text-sm shadow-card transition hover:border-primary/40"
            >
              <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-primary-ink"><MapPin className="size-4" aria-hidden /></span>
              <span className="text-muted">{t('Near:')}</span>
              <span className="font-semibold text-ink">{loc.location ? (loc.location.label ? t(loc.location.label) : t('Pinned on the map')) : t('Set your location')}</span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </button>
          </div>
          <HeroArt className="hidden lg:block" />
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-24 px-4 pb-8 sm:px-6">
        <section id="services" className="scroll-mt-24">
          <SectionHeading eyebrow={t('Services')} title={t('What do you need help with?')} subtitle={t('Ten everyday home services. Pick one to see who near you is free, ranked and explained.')} />
          <CategoryGrid onPick={go} />
        </section>

        <section>
          <SectionHeading eyebrow={t('How it works')} title={t('From problem to done, in four steps')} />
          <HowItWorks />
        </section>

        <section>
          <SectionHeading eyebrow={t('Why KaamSetu')} title={t('Built so both sides can trust the visit')} subtitle={t('Everything below is how the app actually works, not a promise on a banner.')} />
          <Features />
        </section>

        {user?.role !== 'customer' && user?.role !== 'admin' && <ProviderCta />}
      </div>

      <LocationDialog
        {...loc}
        open={dialog.open}
        onClose={() => setDialog({ open: false, category: null })}
        onChosen={(value) => { if (dialog.category) navigate(searchUrl(dialog.category, value)); }}
      />
    </>
  );
}
