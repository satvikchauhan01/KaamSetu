import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ErrorBoundary from './ErrorBoundary.jsx';
import Header from './layout/Header.jsx';
import Footer from './layout/Footer.jsx';
import MobileTabBar from './layout/MobileTabBar.jsx';
import StatusBanners from './layout/StatusBanners.jsx';
import ScrollToTop from './layout/ScrollToTop.jsx';

// Pages that draw their own full-width sections (the landing page) skip the container.
const FULL_BLEED = new Set(['/']);

export default function Layout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const wide = FULL_BLEED.has(pathname);
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">
        {t('Skip to content')}
      </a>
      <StatusBanners />
      <Header />
      <main id="main" className="flex-1">
        <ErrorBoundary resetKey={pathname}>
          {wide ? <Outlet /> : (
            <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-12 md:pt-10">
              <Outlet />
            </div>
          )}
        </ErrorBoundary>
      </main>
      <Footer />
      <MobileTabBar />
    </div>
  );
}
