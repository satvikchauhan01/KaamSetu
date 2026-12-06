// The server explains each ranking in short English labels (paper VI-B). This turns
// them into the user's language. Known shapes are matched; anything else is shown
// as it came, with "Rs." written as the rupee sign. Pure, so it is tested (R7.5).
import { dateLabel, unitTime } from './format.js';
import { tr } from './i18nText.js';

const money = (amount) => `₹${amount}`;

// "Tomorrow at 9:00 AM", from the slot's own date and unit rather than parsed text.
export const slotWhen = (slot) => tr('{{day}} at {{time}}', { day: dateLabel(slot.date), time: unitTime(slot.startUnit) });

const SHAPES = [
  [/^([\d.]+) km away$/, (m) => tr('{{km}} km away', { km: m[1] })],
  [/^([\d.]+) \/ 5 from (\d+) reviews$/, (m) => tr('{{avg}} / 5 from {{count}} reviews', { avg: m[1], count: m[2] })],
  [/^Lowest price here, Rs\. ?([\d,.]+)$/, (m) => tr('Lowest price here, {{price}}', { price: money(m[1]) })],
  [/^From Rs\. ?([\d,.]+)$/, (m) => tr('From {{price}}', { price: money(m[1]) })],
  [/^Accepts (\d+)% of requests$/, (m) => tr('Accepts {{n}}% of requests', { n: m[1] })],
  [/^1 year's experience$/, () => tr("1 year's experience")],
  [/^(\d+) years' experience$/, (m) => tr("{{n}} years' experience", { n: m[1] })],
  [/^New$/, () => tr('New')],
];

export function reasonText(reason, slot) {
  if (reason.factor === 'time' && slot) return tr('Free {{when}}', { when: slotWhen(slot) });
  for (const [re, make] of SHAPES) {
    const m = reason.text.match(re);
    if (m) return make(m);
  }
  return reason.text.replace(/Rs\. ?/g, '₹');
}
