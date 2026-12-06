// English and Hindi UI (paper V-B). The English text itself is the key, so a
// string without a Hindi entry still shows in English instead of a raw key.
// i18n/hi.test.js checks that every t('...') in customer and provider screens
// has a Hindi entry. Admin screens stay in English (ROADMAP Phase 9).
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import hi from './hi.js';
import { LANG_KEY, pickLanguage } from '../lib/language.js';
import { setHelperLanguage } from '../lib/i18nText.js';

const saved = (() => {
  try { return localStorage.getItem(LANG_KEY); } catch { return null; }
})();

function apply(lng) {
  setHelperLanguage(i18n.t.bind(i18n), lng);
  document.documentElement.lang = lng;
  try { localStorage.setItem(LANG_KEY, lng); } catch { /* private mode: not saved */ }
}

i18n.use(initReactI18next).init({
  lng: pickLanguage(saved, navigator.languages ?? [navigator.language]),
  fallbackLng: 'en',
  resources: { en: { translation: {} }, hi: { translation: hi } },
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  interpolation: { escapeValue: false }, // React already escapes
  react: { useSuspense: false },
});
apply(i18n.language);
i18n.on('languageChanged', apply);

export default i18n;
