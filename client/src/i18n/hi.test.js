// Every t('...') / tr('...') string in customer and provider code needs a Hindi entry,
// so a new screen cannot quietly stay English-only. Admin screens are exempt.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import hi, { HINDI_PARTS } from './hi.js';

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(src, { recursive: true })
  .map(String)
  .filter((f) => /\.(jsx?|mjs)$/.test(f) && !/\.test\./.test(f))
  .filter((f) => !/(^|[\\/])admin[\\/]/.test(f) && !f.startsWith('i18n'));

const CALL = /\b(?:t|tr|tk)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;

function keysIn(file) {
  const text = readFileSync(path.join(src, file), 'utf8');
  return [...text.matchAll(CALL)].map((m) => m[2].replace(/\\(['"\\])/g, '$1'));
}

describe('Hindi translations', () => {
  const used = new Map();
  for (const f of files) for (const k of keysIn(f)) if (!used.has(k)) used.set(k, f);

  test('every UI string has a Hindi entry', () => {
    const missing = [...used].filter(([k]) => !hi[k]).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  test('Hindi entries keep the same {{values}} as the English', () => {
    const bad = Object.entries(hi).filter(([en, h]) => {
      const vars = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
      return vars(en) !== vars(h);
    }).map(([en]) => en);
    expect(bad).toEqual([]);
  });

  // The parts are merged with spread, so a key in two files would silently win once.
  test('no English key is in two Hindi files', () => {
    const seen = new Map();
    const twice = [];
    for (const [part, entries] of Object.entries(HINDI_PARTS)) {
      for (const k of Object.keys(entries)) {
        if (seen.has(k)) twice.push(`${k} (${seen.get(k)}, ${part})`);
        else seen.set(k, part);
      }
    }
    expect(twice).toEqual([]);
  });
});

// Text that is picked at run time (labels in data tables, hints by status) never
// appears as t('...') in the code, so it is collected by calling the helpers.
import { CATEGORIES, STATUS } from '../lib/format.js';
import { bookingSteps, nextStepHint } from '../lib/bookingSteps.js';
import { setHelperLanguage } from '../lib/i18nText.js';
import { NAV, roleLabel } from '../components/layout/nav.js';
import { DAY_NAMES } from '../lib/slots.js';

test('labels and hints chosen at run time have Hindi entries', () => {
  const seen = new Set();
  setHelperLanguage((k) => { seen.add(k); return k; }, 'en');
  for (const status of Object.keys(STATUS)) {
    for (const pricingModel of ['FIXED', 'INSPECTION']) {
      for (const decision of [undefined, 'APPROVED']) {
        const b = { status, service: { pricingModel }, quote: { decision }, history: [] };
        bookingSteps(b);
        nextStepHint(b, 'customer');
        nextStepHint(b, 'provider');
      }
    }
  }
  setHelperLanguage(null, 'en');
  const fixed = [
    ...Object.values(CATEGORIES).flatMap((c) => [c.label, c.blurb]),
    ...Object.values(STATUS).map((s) => s.label),
    ...['guest', 'customer', 'provider'].flatMap((r) => NAV[r].map((l) => l.label)),
    ...['customer', 'provider', 'admin'].map(roleLabel),
    ...DAY_NAMES,
  ];
  const missing = [...seen, ...fixed].filter((k) => !hi[k]);
  expect(missing).toEqual([]);
});

// Notification templates are written on the server (msg('...') calls) and shown
// here, so they need Hindi entries too.
test('server notification templates have Hindi entries', () => {
  const server = path.join(src, '..', '..', 'server', 'src', 'modules');
  const files = ['notifications/notifications.messages.js', 'notifications/notifications.more.js', 'notifications/notifications.handlers.js', 'payments/payments.sweep.js'];
  const MARKED = /\b(?:msg|tpl)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
  const templates = new Set();
  for (const f of files) {
    const text = readFileSync(path.join(server, f), 'utf8');
    for (const m of text.matchAll(MARKED)) templates.add(m[2].replace(/\\(['"\\])/g, '$1'));
  }
  expect(templates.size).toBeGreaterThan(30);
  expect([...templates].filter((k) => !hi[k])).toEqual([]);
});
