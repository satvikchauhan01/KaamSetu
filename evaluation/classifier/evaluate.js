// Phase 10 classifier evaluation on the held-out test split (paper Section VIII-C, Table IX).
//
// Evaluates M1 (keywords) and shipped M2 (TF-IDF + logistic regression) on the
// stratified test split of starter.developer.jsonl (or a given dataset file).
// M3 (LLM) stays off by default (R1.5, R8.1).
//
// Usage:
//   node evaluation/classifier/evaluate.js [dataset.jsonl] [--out evaluation/results/classifier.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, CLASSIFIER_THRESHOLD } from '../../server/src/config/constants.js';
import { classifyKeywords } from '../../server/src/modules/classifier/keywords.js';
import { MODEL_FILE, m2FromJson, predictM2 } from '../../server/src/modules/classifier/m2.js';
import { countBy, loadDataset } from './dataset.js';
import { pct, scoreByLanguage, scorePredictions } from './metrics.js';
import { DEFAULT_DATASET, SPLIT_SEED, stratifiedSplit } from './split.js';
import { latencyStats, parseArgs } from '../lib/evalServer.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = parseArgs(process.argv.slice(2));
const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const file = path.resolve(positional[0] ?? DEFAULT_DATASET);
const relFile = path.relative(root, file).split(path.sep).join('/');
const outFile = path.resolve(args.out ?? path.join(root, 'evaluation', 'results', 'classifier.json'));

const rows = loadDataset(file);
const parts = stratifiedSplit(rows);
const testRows = parts.test;
const gold = testRows.map((r) => r.category);

const modelJson = JSON.parse(fs.readFileSync(MODEL_FILE, 'utf8'));
const m2Model = m2FromJson(modelJson);
const startedAt = new Date();

function evaluateMethod(name, predictFn) {
  const predicted = [];
  const confidences = [];
  const top3Hits = [];
  const latencies = [];
  const misclassified = [];

  for (const row of testRows) {
    const t0 = performance.now();
    const res = predictFn(row.text);
    const ms = performance.now() - t0;
    latencies.push(ms);

    const pred = res?.category ?? null;
    const conf = res?.confidence ?? 0;
    const top3 = (res?.ranked ?? []).slice(0, 3).map((x) => x.category);

    predicted.push(pred);
    confidences.push(conf);
    top3Hits.push(top3.includes(row.category));

    if (pred !== row.category) {
      misclassified.push({
        text: row.text,
        lang: row.lang,
        gold: row.category,
        predicted: pred,
        confidence: Math.round(conf * 1000) / 1000,
        top3,
      });
    }
  }

  const overall = scorePredictions(gold, predicted, CATEGORIES);
  const byLanguage = scoreByLanguage(testRows, predicted, CATEGORIES);
  const aboveIdx = confidences.map((c, i) => (c >= CLASSIFIER_THRESHOLD ? i : -1)).filter((i) => i >= 0);
  const aboveCorrect = aboveIdx.filter((i) => predicted[i] === gold[i]).length;
  const top3Correct = top3Hits.filter(Boolean).length;

  return {
    method: name,
    overall,
    byLanguage,
    threshold: CLASSIFIER_THRESHOLD,
    aboveThresholdCount: aboveIdx.length,
    belowThresholdCount: testRows.length - aboveIdx.length,
    aboveThresholdAccuracy: aboveIdx.length ? aboveCorrect / aboveIdx.length : null,
    top3Correct,
    top3Accuracy: testRows.length ? top3Correct / testRows.length : 0,
    timingMs: latencyStats(latencies),
    misclassified,
  };
}

// Warm up JIT once before measuring microsecond timings.
classifyKeywords(testRows[0].text);
predictM2(testRows[0].text, m2Model);

const m1 = evaluateMethod('M1 Keyword baseline', (text) => classifyKeywords(text));
const m2 = evaluateMethod('M2 TF-IDF + LR', (text) => predictM2(text, m2Model));

const output = {
  script: 'evaluation/classifier/evaluate.js',
  ranAt: startedAt.toISOString(),
  node: process.version,
  dataset: {
    file: relFile,
    developerWritten: relFile.includes('.developer.'),
    warning: relFile.includes('.developer.')
      ? 'Developer-written starter data (R8.1). Numbers reflect a smoke test on synthetic prompts, not real customer descriptions.'
      : null,
    totalRows: rows.length,
    split: { seed: SPLIT_SEED, train: parts.train.length, validation: parts.validation.length, test: testRows.length },
    testCounts: countBy(testRows),
  },
  shippedModel: {
    file: path.relative(root, fileURLToPath(MODEL_FILE)).split(path.sep).join('/'),
    trainedAt: modelJson.trainedAt ?? null,
    dataMeta: modelJson.data ?? null,
    leakFreeTestCheck: modelJson.data?.testRowsHeldOut === testRows.length,
  },
  methods: {
    M1: m1,
    M2: m2,
    M3: {
      method: 'M3 Zero-shot LLM',
      status: 'off',
      note: 'CLASSIFIER_LLM=off by default (owner chose built-in classification only on 2026-12-06; R1.5, R8.1). Not executed.',
    },
  },
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(output, null, 2)}\n`);

console.log(`\nClassifier evaluation on held-out test split (${testRows.length} rows, developerWritten=${output.dataset.developerWritten})`);
for (const m of [m1, m2]) {
  const l = m.byLanguage;
  console.log(
    `- ${m.method.padEnd(20)} acc=${pct(m.overall.accuracy)}  macro-F1=${pct(m.overall.macroF1)}`
    + `  | en=${pct(l.en.macroF1)}  hinglish=${pct(l.hinglish.macroF1)}  hi=${pct(l.hi.macroF1)}`
    + `  | top3=${pct(m.top3Accuracy)}  avg=${m.timingMs.meanMs}ms`,
  );
}
console.log(`- M3 Zero-shot LLM      off (CLASSIFIER_LLM=off)`);
console.log(`Saved: ${path.relative(root, outFile)}`);
