// Deterministic train / validation / test split, stratified by category AND
// language, so every language is present in every part. The same file and seed
// always give the same split: the test part stays untouched until Phase 10.
//
// Run directly to print the sizes:  node evaluation/classifier/split.js [file]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seededRandom, shuffle } from '../../server/src/modules/classifier/text.js';
import { loadDataset } from './dataset.js';

export const SPLIT_SEED = 20261206;
export const DEFAULT_DATASET = fileURLToPath(new URL('./data/starter.developer.jsonl', import.meta.url));

export function stratifiedSplit(rows, { seed = SPLIT_SEED, validation = 0.15, test = 0.15 } = {}) {
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.category}|${r.lang}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const random = seededRandom(seed);
  const out = { train: [], validation: [], test: [] };
  // Sorted keys: the order of lines in the file does not change which rows go where.
  for (const key of [...groups.keys()].sort()) {
    const group = shuffle(groups.get(key), random);
    // Groups of 3 or more give at least one row to test and validation each.
    const nTest = group.length >= 3 ? Math.max(1, Math.round(group.length * test)) : 0;
    const nVal = group.length >= 3 ? Math.max(1, Math.round(group.length * validation)) : 0;
    out.test.push(...group.slice(0, nTest));
    out.validation.push(...group.slice(nTest, nTest + nVal));
    out.train.push(...group.slice(nTest + nVal));
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] ?? DEFAULT_DATASET;
  const parts = stratifiedSplit(loadDataset(file));
  for (const [name, rows] of Object.entries(parts)) console.log(`${name.padEnd(10)} ${rows.length}`);
}
