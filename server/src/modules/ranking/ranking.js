// Stage 2 of paper Section VI-B: the weighted score S = sum(w_i * f_i) and the
// reason labels. Pure functions, so the formulas can be tested on their own and
// reused by the evaluation scripts.
import {
  BAYES_C, EARLIEST_SLOT_HORIZON_HOURS, EXPERIENCE_CAP_YEARS, MAX_REASON_LABELS, NEW_PROVIDER_REVIEWS, RANKING_FACTORS,
} from '../../config/constants.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const round = (x, places = 4) => Math.round(x * 10 ** places) / 10 ** places;

// Paper eq. 3. With no reviews anywhere on the platform there is no prior to
// use, so nobody gets rating points (the order is then decided by the other factors).
export function bayesianRating({ ratingSum = 0, ratingCount = 0 }, platformMean) {
  if (platformMean == null) return ratingCount ? ratingSum / ratingCount : null;
  return (BAYES_C * platformMean + ratingSum) / (BAYES_C + ratingCount);
}

// a x (1 - c) over the provider's recent decided requests; see reliability.service.js.
export function reliabilityScore({ acceptanceRate, cancellationRate }) {
  return clamp01(acceptanceRate * (1 - cancellationRate));
}

// Each factor scaled to 0..1 as in the paper. `priceRange` is over the current candidates.
export function factorsFor(c, { priceRange, platformMean }) {
  const rb = bayesianRating(c, platformMean);
  const { min, max } = priceRange;
  return {
    distance: clamp01(1 - c.distanceKm / c.serviceRadiusKm),
    rating: rb == null ? 0 : clamp01(rb / 5),
    price: max === min ? 1 : clamp01(1 - (c.pricePaise - min) / (max - min)),
    reliability: reliabilityScore(c.reliability),
    time: clamp01(1 - Math.min(c.hoursToSlot, EARLIEST_SLOT_HORIZON_HOURS) / EARLIEST_SLOT_HORIZON_HOURS),
    experience: clamp01((c.experienceYears || 0) / EXPERIENCE_CAP_YEARS),
  };
}

const rupees = (paise) => `Rs. ${(paise / 100).toLocaleString('en-IN')}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One short label per factor. A factor that has nothing honest to say returns null
// (for example the rating of a provider with fewer than 5 reviews).
function labelFor(factor, c, f, priceSpread) {
  switch (factor) {
    case 'distance': return `${c.distanceKm.toFixed(1)} km away`;
    case 'rating':
      return c.ratingCount >= NEW_PROVIDER_REVIEWS
        ? `${(c.ratingSum / c.ratingCount).toFixed(1)} / 5 from ${c.ratingCount} reviews` : null;
    case 'price': // "Lowest" only when prices differ; with equal prices everyone has f_price = 1
      return priceSpread && f.price === 1 ? `Lowest price here, ${rupees(c.pricePaise)}` : `From ${rupees(c.pricePaise)}`;
    case 'reliability':
      return c.reliability.fromPlatform ? null : `Accepts ${Math.round(c.reliability.acceptanceRate * 100)}% of requests`;
    case 'time': return `Free ${c.slotLabel}`;
    case 'experience': return c.experienceYears ? plural(c.experienceYears, "year's experience", "years' experience") : null;
    default: return null;
  }
}

// Labels come from the largest weighted terms, so the explanation always matches
// the ranking. Providers with fewer than NEW_PROVIDER_REVIEWS reviews get "New".
export function reasonsFor(c, f, weights, { priceSpread = false } = {}) {
  const isNew = (c.ratingCount || 0) < NEW_PROVIDER_REVIEWS;
  const terms = RANKING_FACTORS
    .map((factor, order) => ({ factor, order, value: weights[factor] * f[factor] }))
    .filter((t) => t.value > 0)
    .sort((a, b) => b.value - a.value || a.order - b.order);
  const labels = [];
  const room = MAX_REASON_LABELS - (isNew ? 1 : 0);
  for (const t of terms) {
    if (labels.length >= room) break;
    const text = labelFor(t.factor, c, f, priceSpread);
    if (text) labels.push({ factor: t.factor, text });
  }
  if (isNew) labels.push({ factor: 'new', text: 'New' });
  return labels;
}

// Scores and sorts the candidates that passed stage 1. Ties go to the nearer provider.
export function rankCandidates(candidates, weights, { platformMean } = {}) {
  if (!candidates.length) return [];
  const prices = candidates.map((c) => c.pricePaise);
  const priceRange = { min: Math.min(...prices), max: Math.max(...prices) };
  return candidates
    .map((c) => {
      const f = factorsFor(c, { priceRange, platformMean });
      const score = RANKING_FACTORS.reduce((s, k) => s + weights[k] * f[k], 0);
      return {
        ...c,
        score: round(score),
        factors: Object.fromEntries(RANKING_FACTORS.map((k) => [k, round(f[k])])),
        reasons: reasonsFor(c, f, weights, { priceSpread: priceRange.max > priceRange.min }),
      };
    })
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);
}
