// Dataset format for the problem classifier (paper VI-C).
//
// One JSON object per line (JSON Lines):
//   {"text": "...", "category": "plumber", "lang": "en" | "hinglish" | "hi"}
//
// `category` must be one of the ten platform categories; `lang` records how the
// description was written so results can be split by language (paper Table VII).
import fs from 'node:fs';
import { CATEGORIES } from '../../server/src/config/constants.js';
import { normalize } from '../../server/src/modules/classifier/text.js';

export const LANGS = Object.freeze(['en', 'hinglish', 'hi']);

// Reads and checks a dataset file. Throws with every problem listed, so a bad
// line is never silently skipped (that would change the reported numbers).
export function loadDataset(file) {
  const rows = [];
  const problems = [];
  const seen = new Map();
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const at = `line ${i + 1}`;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      problems.push(`${at}: not valid JSON`);
      return;
    }
    if (typeof row.text !== 'string' || !row.text.trim()) problems.push(`${at}: "text" is missing`);
    if (!CATEGORIES.includes(row.category)) problems.push(`${at}: unknown category "${row.category}"`);
    if (!LANGS.includes(row.lang)) problems.push(`${at}: "lang" must be one of ${LANGS.join(', ')}`);
    const key = normalize(row.text ?? '');
    if (seen.has(key)) problems.push(`${at}: same text as line ${seen.get(key)}`);
    seen.set(key, i + 1);
    rows.push({ text: row.text, category: row.category, lang: row.lang });
  });
  if (problems.length) throw new Error(`${file} has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  return rows;
}

// Rows per category and language, for the results files.
export function countBy(rows) {
  const out = {};
  for (const r of rows) {
    out[r.category] ??= {};
    out[r.category][r.lang] = (out[r.category][r.lang] ?? 0) + 1;
  }
  return out;
}
