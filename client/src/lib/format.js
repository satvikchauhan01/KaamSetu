// Display helpers. Kept free of React so they can be unit-tested (R7.5).
import { serverNow } from './clock.js';
import { currentLocale, tr } from './i18nText.js';

export const CATEGORIES = {
  electrician: { label: 'Electrician', blurb: 'Wiring, fans, switches, MCB trips' },
  plumber: { label: 'Plumber', blurb: 'Taps, leaks, drains, tanks' },
  carpenter: { label: 'Carpenter', blurb: 'Doors, locks, furniture repair' },
  ac_repair: { label: 'AC Repair', blurb: 'Cooling, gas refill, servicing' },
  appliance_repair: { label: 'Appliance Repair', blurb: 'Washing machine, fridge, geyser' },
  painter: { label: 'Painter', blurb: 'Walls, damp patches, polish' },
  home_cleaning: { label: 'Home Cleaning', blurb: 'Deep cleaning, kitchen, sofa' },
  pest_control: { label: 'Pest Control', blurb: 'Cockroach, termite, bed bugs' },
  salon_at_home: { label: 'Salon at Home', blurb: 'Haircut, facial, grooming' },
  ro_service: { label: 'RO Service', blurb: 'Purifier service and filters' },
};

export const categoryLabel = (key) => (CATEGORIES[key] ? tr(CATEGORIES[key].label) : key);
export const categoryBlurb = (key) => (CATEGORIES[key] ? tr(CATEGORIES[key].blurb) : '');

export function rupees(paise) {
  if (paise === null || paise === undefined) return '';
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100);
}

export function priceLabel(service) {
  if (service.pricingModel === 'HOURLY') return tr('{{price}}/hr', { price: rupees(service.pricePaise) });
  if (service.pricingModel === 'INSPECTION') {
    return service.visitChargePaise ? tr('Visit {{price}} + quote', { price: rupees(service.visitChargePaise) }) : tr('Free visit + quote');
  }
  return rupees(service.pricePaise);
}

// Unit 21 -> "10:30 AM" (a unit is 30 minutes from midnight).
export function unitTime(unit) {
  const minutes = unit * 30;
  const h24 = Math.floor(minutes / 60) % 24;
  const m = String(minutes % 60).padStart(2, '0');
  const suffix = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${suffix}`;
}

export const durationLabel = (minutes) => {
  if (minutes < 60) return tr('{{m}} min', { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? tr('{{h}} hr {{m}} min', { h, m }) : tr('{{h}} hr', { h });
};

const IST_OFFSET_MS = 330 * 60 * 1000;

// Today's date in India time, as YYYY-MM-DD, matching the server (R4.5).
export const indiaToday = (now = serverNow()) => new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function dateLabel(date, today = indiaToday()) {
  if (date === today) return tr('Today');
  if (date === addDays(today, 1)) return tr('Tomorrow');
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(currentLocale(), {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

export const STATUS = {
  PENDING: { label: 'Waiting for provider', tone: 'amber' },
  ACCEPTED: { label: 'Confirmed', tone: 'blue' },
  ON_THE_WAY: { label: 'On the way', tone: 'blue' },
  QUOTED: { label: 'Quote sent', tone: 'violet' },
  IN_PROGRESS: { label: 'Work in progress', tone: 'blue' },
  COMPLETED: { label: 'Completed', tone: 'green' },
  REJECTED: { label: 'Declined', tone: 'red' },
  EXPIRED: { label: 'Expired', tone: 'slate' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
};

export const statusLabel = (status) => (STATUS[status] ? tr(STATUS[status].label) : status);

export const ratingLabel = (rating) =>
  rating?.count
    ? tr(rating.count === 1 ? '{{avg}} / 5 (1 review)' : '{{avg}} / 5 ({{count}} reviews)', { avg: rating.average.toFixed(1), count: rating.count })
    : tr('New');
