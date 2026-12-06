// Trains the shipped M2 model (paper VI-C).
//
//   node evaluation/classifier/train.js [dataset.jsonl]
//
// 1. Splits the dataset (split.js). The test part is NOT used here; Phase 10
//    reports test numbers with evaluate.js.
// 2. Fits on train only and checks on validation (a sanity check, saved raw).
// 3. Fits again on train + validation and writes
//    server/src/modules/classifier/model/m2.json, which the server loads.
// Raw output goes to evaluation/classifier/results/ (Rule Book R8.1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../server/src/config/constants.js';
import { fitM2, m2FromJson, m2ToJson, predictM2, MODEL_FILE } from '../../server/src/modules/classifier/m2.js';
import { countBy, loadDataset } from './dataset.js';
import { DEFAULT_DATASET, SPLIT_SEED, stratifiedSplit } from './split.js';
import { pct, scoreByLanguage, scorePredictions } from './metrics.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const file = path.resolve(process.argv[2] ?? DEFAULT_DATASET);
const relFile = path.relative(root, file).split(path.sep).join('/');

const rows = loadDataset(file);
const parts = stratifiedSplit(rows);
const startedAt = new Date();

// Step 2: validation check, on the same rounded weights the server would use.
const checkModel = m2FromJson(m2ToJson(fitM2(parts.train)));
const predicted = parts.validation.map((r) => predictM2(r.text, checkModel)?.category ?? null);
const validation = {
  overall: scorePredictions(parts.validation.map((r) => r.category), predicted, CATEGORIES),
  byLanguage: scoreByLanguage(parts.validation, predicted, CATEGORIES),
  rows: parts.validation.map((r, i) => ({ ...r, predicted: predicted[i] })),
};

// Step 3: the shipped model.
const shippedRows = [...parts.train, ...parts.validation];
const model = fitM2(shippedRows);
const json = m2ToJson(model, {
  trainedAt: startedAt.toISOString(),
  data: {
    file: relFile,
    developerWritten: relFile.includes('.developer.'),
    splitSeed: SPLIT_SEED,
    rowsUsed: shippedRows.length,
    testRowsHeldOut: parts.test.length,
  },
});
fs.mkdirSync(new URL('.', MODEL_FILE), { recursive: true });
fs.writeFileSync(MODEL_FILE, `${JSON.stringify(json)}\n`);

const results = {
  script: 'evaluation/classifier/train.js',
  ranAt: startedAt.toISOString(),
  node: process.version,
  dataset: { file: relFile, rows: rows.length, counts: countBy(rows) },
  split: { seed: SPLIT_SEED, train: parts.train.length, validation: parts.validation.length, test: parts.test.length },
  options: model.options,
  features: model.features,
  finalTrainingLoss: model.finalLoss,
  validation,
};
const outDir = path.join(here, 'results');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `train-${startedAt.toISOString().slice(0, 10)}.json`);
fs.writeFileSync(outFile, `${JSON.stringify(results, null, 2)}\n`);

console.log(`dataset      ${relFile} (${rows.length} rows)`);
console.log(`split        train ${parts.train.length}, validation ${parts.validation.length}, test ${parts.test.length} (held out)`);
console.log(`features     ${model.features} character n-grams`);
console.log(`validation   accuracy ${pct(validation.overall.accuracy)}, macro-F1 ${pct(validation.overall.macroF1)}`);
for (const [lang, s] of Object.entries(validation.byLanguage)) {
  console.log(`  ${lang.padEnd(9)}  accuracy ${pct(s.accuracy)} (${s.correct}/${s.n})`);
}
console.log(`model        ${path.relative(root, fileURLToPath(MODEL_FILE))}`);
console.log(`raw output   ${path.relative(root, outFile)}`);
