// Helpers for the admin ranking-weights editor. The server accepts six weights
// from 0 to 1 that add up to 1 (within 0.001).
export const FACTOR_TEXT = {
  distance: ['Distance', 'Closer providers score higher'],
  rating: ['Rating', 'Bayesian average of reviews'],
  price: ['Price', 'Cheaper starting price scores higher'],
  reliability: ['Reliability', 'Accepts requests and turns up'],
  time: ['Earliest slot', 'Free sooner scores higher'],
  experience: ['Experience', 'Years of work, up to 10'],
};

const round3 = (x) => Math.round(x * 1000) / 1000;

export const weightSum = (w) => round3(Object.values(w).reduce((s, x) => s + Number(x || 0), 0));

export const sumIsValid = (w) => Math.abs(weightSum(w) - 1) <= 0.001;

// Scales the weights so they add up to exactly 1 after rounding. All zero
// gives equal weights.
export function normalizeWeights(w) {
  const keys = Object.keys(w);
  const total = keys.reduce((s, k) => s + Number(w[k] || 0), 0);
  if (total <= 0) {
    const even = Object.fromEntries(keys.map((k) => [k, round3(1 / keys.length)]));
    return fixRounding(even);
  }
  return fixRounding(Object.fromEntries(keys.map((k) => [k, round3(Number(w[k] || 0) / total)])));
}

// Puts the rounding error on the largest weight, so the sum is exactly 1.
function fixRounding(w) {
  const diff = round3(1 - Object.values(w).reduce((s, x) => s + x, 0));
  if (diff === 0) return w;
  const largest = Object.keys(w).reduce((a, b) => (w[a] >= w[b] ? a : b));
  return { ...w, [largest]: round3(w[largest] + diff) };
}
