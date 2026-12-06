// Translation for code outside React components (format.js, bookingSteps.js).
// Kept free of i18next so those helpers stay plain and testable (R7.5): until the
// app installs i18next's `t` here, text comes back in English with {{values}} filled in.
const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars?.[k] ?? ''));

let translate = fill;
let locale = 'en-IN';

export const tr = (text, vars) => translate(text, vars);
export const currentLocale = () => locale;

export function setHelperLanguage(t, lang) {
  translate = t ?? fill;
  locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
}

// Marks text in data tables (steps, features, options) for translation. It returns
// the English unchanged; the component calls t() on it where it is shown, and
// i18n/hi.test.js finds these calls to check the Hindi entry exists.
export const tk = (text) => text;
