// M2 (paper VI-C): TF-IDF over character n-grams + softmax logistic regression.
// Training happens offline (evaluation/classifier/train.js); the server only loads
// the saved weights from model/m2.json and predicts.
import fs from 'node:fs';
import { CATEGORIES } from '../../config/constants.js';
import { logger } from '../../utils/logger.js';
import { fitVectorizer, indexVocab, vectorize } from './tfidf.js';
import { predictProba, trainLogReg } from './logreg.js';

export const M2_FORMAT_VERSION = 1;
export const M2_DEFAULTS = Object.freeze({
  minDf: 1, maxFeatures: 20000, epochs: 400, learningRate: 2, momentum: 0.9, l2: 1e-4,
});
export const MODEL_FILE = new URL('./model/m2.json', import.meta.url);

// rows: [{ text, category }]. Returns a model ready for predictM2.
export function fitM2(rows, options = {}) {
  const o = { ...M2_DEFAULTS, ...options };
  const classes = [...CATEGORIES];
  const vectorizer = indexVocab(fitVectorizer(rows.map((r) => r.text), o));
  const X = rows.map((r) => vectorize(r.text, vectorizer));
  const y = rows.map((r) => classes.indexOf(r.category));
  if (y.includes(-1)) throw new Error('fitM2: a row has an unknown category');
  const features = vectorizer.vocab.length;
  const { W, b, finalLoss } = trainLogReg(X, y, { ...o, classes: classes.length, features });
  return { classes, vectorizer, W, b, features, finalLoss, options: o };
}

const round = (v, digits) => Number(v.toFixed(digits));

// The saved file: rounded numbers keep it small; predictions are checked on the
// round-tripped model by train.js, so the rounding is part of what is measured.
export function m2ToJson(model, meta = {}) {
  const { classes, vectorizer, W, b, features, options } = model;
  return {
    format: M2_FORMAT_VERSION,
    ...meta,
    options,
    classes,
    vocab: vectorizer.vocab,
    idf: vectorizer.idf.map((v) => round(v, 6)),
    W: classes.map((_, c) => Array.from(W.subarray(c * features, (c + 1) * features), (v) => round(v, 5))),
    b: Array.from(b, (v) => round(v, 5)),
  };
}

export function m2FromJson(json) {
  if (json.format !== M2_FORMAT_VERSION) throw new Error(`m2.json format ${json.format} is not supported`);
  const same = json.classes.length === CATEGORIES.length && json.classes.every((c, i) => c === CATEGORIES[i]);
  if (!same) throw new Error('m2.json was trained for a different list of categories; train it again');
  const features = json.vocab.length;
  return {
    classes: json.classes,
    vectorizer: indexVocab({ vocab: json.vocab, idf: json.idf }),
    W: Float64Array.from(json.W.flat()),
    b: Float64Array.from(json.b),
    features,
    meta: { trainedAt: json.trainedAt, data: json.data },
  };
}

// Returns null when the text has no n-gram the model has seen (nothing to go on).
export function predictM2(text, model) {
  const x = vectorize(text, model.vectorizer);
  if (!x.idx.length) return null;
  const p = predictProba(x, model);
  const ranked = model.classes
    .map((category, i) => ({ category, probability: p[i] }))
    .sort((a, b) => b.probability - a.probability);
  return { ranked, category: ranked[0].category, confidence: ranked[0].probability };
}

// The shipped model, loaded once. A missing or outdated file is not fatal: the
// service falls back to M1 keywords and says so in the log.
let shipped;
export function shippedM2() {
  if (shipped !== undefined) return shipped;
  try {
    shipped = m2FromJson(JSON.parse(fs.readFileSync(MODEL_FILE, 'utf8')));
  } catch (err) {
    shipped = null;
    logger.warn('classifier: M2 model not loaded, using M1 keywords', { reason: err.message });
  }
  return shipped;
}
