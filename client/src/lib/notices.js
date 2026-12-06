// Notifications arrive with their English template and values (server
// utils/message.js). This shows them in the reader's language, formatting the
// date, time and money itself so Hindi readers get Hindi dates. Old notices
// without a template are shown as they were stored. Pure, so it is tested (R7.5).
import { dateLabel, rupees, unitTime } from './format.js';
import { tr } from './i18nText.js';

export function noticeVars(vars = {}) {
  const out = { ...vars };
  if (vars.date && Number.isInteger(vars.unit)) {
    out.when = tr('{{day}} at {{time}}', { day: dateLabel(vars.date), time: unitTime(vars.unit) });
  }
  if (Number.isInteger(vars.amountPaise)) out.amount = rupees(vars.amountPaise);
  return out;
}

export function noticeText(n) {
  const vars = noticeVars(n.i18n?.vars);
  return {
    title: n.i18n?.title ? tr(n.i18n.title, vars) : n.title,
    body: n.i18n?.body ? tr(n.i18n.body, vars) : n.body,
  };
}

// "just now", "5 min ago", "3 hr ago", then the date.
export function timeAgo(date, now = Date.now(), locale = 'en-IN') {
  const minutes = Math.round((now - new Date(date).getTime()) / 60000);
  if (minutes < 1) return tr('just now');
  if (minutes < 60) return tr('{{n}} min ago', { n: minutes });
  const hours = Math.round(minutes / 60);
  return hours < 24 ? tr('{{n}} hr ago', { n: hours }) : new Date(date).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
