// Which language to start the app in. Pure, so it can be tested (R7.5).
export const LANGUAGES = { en: 'English', hi: 'हिन्दी' };
export const LANG_KEY = 'ks_lang';

export function pickLanguage(saved, browserLanguages = []) {
  if (saved && LANGUAGES[saved]) return saved;
  return browserLanguages.some((l) => String(l).toLowerCase().startsWith('hi')) ? 'hi' : 'en';
}
