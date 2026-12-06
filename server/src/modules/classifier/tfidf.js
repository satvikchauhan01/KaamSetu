// M2 part 1: TF-IDF over character n-grams (paper VI-C), written to behave like
// scikit-learn's TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5)) with
// smooth idf and l2 normalisation.
import { charNgrams, normalize } from './text.js';

// Learns the vocabulary and idf weights from the training texts. n-grams seen in
// fewer than `minDf` texts are dropped; at most `maxFeatures` of the most
// frequent n-grams are kept (ties broken alphabetically, so the result repeats).
// minDf = 1 is scikit-learn's default; with a small dataset every n-gram counts.
export function fitVectorizer(texts, { minDf = 1, maxFeatures = 20000 } = {}) {
  const df = new Map();
  for (const t of texts) {
    for (const g of new Set(charNgrams(normalize(t)))) df.set(g, (df.get(g) ?? 0) + 1);
  }
  const kept = [...df.entries()]
    .filter(([, n]) => n >= minDf)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, maxFeatures)
    .map(([g]) => g)
    .sort();
  const n = texts.length;
  return {
    vocab: kept,
    idf: kept.map((g) => Math.log((1 + n) / (1 + df.get(g))) + 1),
  };
}

// Index for fast lookup; built once per loaded model.
export const indexVocab = (vectorizer) => ({ ...vectorizer, index: new Map(vectorizer.vocab.map((g, i) => [g, i])) });

// Sparse, l2-normalised TF-IDF vector: { idx: number[], val: number[] }.
export function vectorize(text, vectorizer) {
  const counts = new Map();
  for (const g of charNgrams(normalize(text))) {
    const i = vectorizer.index.get(g);
    if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  const idx = [...counts.keys()].sort((a, b) => a - b);
  const val = idx.map((i) => counts.get(i) * vectorizer.idf[i]);
  const norm = Math.sqrt(val.reduce((s, v) => s + v * v, 0)) || 1;
  return { idx, val: val.map((v) => v / norm) };
}
