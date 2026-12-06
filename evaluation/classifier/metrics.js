// Accuracy, per-class precision / recall / F1 and macro-F1 (paper Table VII).
// Macro-F1 averages F1 over the classes that appear in the gold labels, so a
// category with no test rows does not count as a zero.

export function scorePredictions(gold, predicted, classes) {
  const n = gold.length;
  let correct = 0;
  const perClass = {};
  for (const c of classes) perClass[c] = { tp: 0, fp: 0, fn: 0, support: 0 };
  gold.forEach((g, i) => {
    const p = predicted[i];
    perClass[g].support += 1;
    if (p === g) {
      correct += 1;
      perClass[g].tp += 1;
    } else {
      perClass[g].fn += 1;
      if (p && perClass[p]) perClass[p].fp += 1;
    }
  });
  const present = classes.filter((c) => perClass[c].support > 0);
  for (const c of classes) {
    const { tp, fp, fn } = perClass[c];
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const recall = tp + fn ? tp / (tp + fn) : 0;
    perClass[c] = { ...perClass[c], precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0 };
  }
  const macroF1 = present.length ? present.reduce((s, c) => s + perClass[c].f1, 0) / present.length : 0;
  return { n, correct, accuracy: n ? correct / n : 0, macroF1, perClass };
}

// Same scores, one set per language.
export function scoreByLanguage(rows, predicted, classes) {
  const out = {};
  for (const lang of [...new Set(rows.map((r) => r.lang))].sort()) {
    const idx = rows.map((r, i) => (r.lang === lang ? i : -1)).filter((i) => i >= 0);
    out[lang] = scorePredictions(idx.map((i) => rows[i].category), idx.map((i) => predicted[i]), classes);
  }
  return out;
}

export const pct = (x) => `${(x * 100).toFixed(1)}%`;
