import { ArrowLeft, Compass } from 'lucide-react';
import { ButtonLink } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
      <span className="text-7xl font-extrabold text-aurora">404</span>
      <span className="mt-6 grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-ink">
        <Compass className="size-7" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold">{t('This page does not exist')}</h1>
      <p className="mt-2 text-sm text-muted">{t('The link may be old, or the address has a typo.')}</p>
      <ButtonLink to="/" icon={ArrowLeft} className="mt-6">{t('Back to home')}</ButtonLink>
    </div>
  );
}
