// Text handling shared by M1, M2 and the evaluation scripts (paper VI-C).
// Pure functions: no database, no environment.

const DEVANAGARI = /[ऀ-ॿ]/;
const LATIN = /[a-z]/i;

// Small spelling normalisations that people mix freely when typing on a phone:
// - Hindi: the nukta (ज़ / ज) and chandrabindu / anusvara (ँ / ं) are treated as the same letter;
// - Hinglish: doubled vowels are collapsed ("paani" -> "pani", "deewar" -> "dewar").
export function normalize(text) {
  return String(text)
    .normalize('NFC')
    .toLowerCase()
    .replace(/़/g, '')
    .replace(/ँ/g, 'ं')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scriptOf(text) {
  const deva = DEVANAGARI.test(text);
  const latin = LATIN.test(text);
  if (deva && latin) return 'mixed';
  return deva ? 'devanagari' : 'latin';
}

// Character n-grams inside word boundaries, the same as scikit-learn's
// analyzer="char_wb": each word is padded with a space and a word shorter than
// n gives one n-gram. Lengths 2 to 5, as in the paper.
export function charNgrams(normalized, minN = 2, maxN = 5) {
  const grams = [];
  for (const word of normalized.split(' ')) {
    if (!word) continue;
    const w = Array.from(` ${word} `);
    for (let n = minN; n <= maxN; n++) {
      if (w.length <= n) {
        grams.push(w.join(''));
        break;
      }
      for (let i = 0; i + n <= w.length; i++) grams.push(w.slice(i, i + n).join(''));
    }
  }
  return grams;
}

// Deterministic random numbers (mulberry32), so splits and training repeat exactly.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
