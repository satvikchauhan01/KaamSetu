import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { auth } from '../../api/endpoints.js';
import { useAuth } from '../../hooks/useAuth.jsx';
import { LANGUAGES } from '../../lib/language.js';

// English / Hindi switch in the header. The button names the language it switches
// to, in that language, the way Indian sites usually do ("हिन्दी" / "English").
// For a logged-in user the choice is also saved on the account, so messages and
// notifications follow it, and it comes back on another device.
export default function LanguageToggle({ className = '' }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const next = i18n.language === 'hi' ? 'en' : 'hi';

  // After login, the account's saved language wins over this browser's.
  useEffect(() => {
    if (user?.language && user.language !== i18n.language) i18n.changeLanguage(user.language);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = () => {
    i18n.changeLanguage(next);
    if (user) auth.updateMe({ language: next }).catch(() => { /* still switched on this device */ });
  };

  return (
    <button
      type="button" onClick={change} lang={next}
      aria-label={t('Switch language to {{lang}}', { lang: LANGUAGES[next] })}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 text-sm font-semibold text-ink-2 transition hover:border-line-strong hover:text-ink ${className}`}
    >
      <Languages className="size-4" aria-hidden />
      <span className="hidden sm:inline">{LANGUAGES[next]}</span>
      <span className="sm:hidden">{next === 'hi' ? 'हि' : 'EN'}</span>
    </button>
  );
}
