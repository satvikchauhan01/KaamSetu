// Phase 10 SUS calculator (paper Section VIII-E, Table XI).
//
// Implements Brooke (1996) SUS scoring (0..100) and Bangor et al. (2009)
// adjective ratings, grouped by customer and provider roles.
//
// Usage:
//   node evaluation/sus/calculate.js [responses.json] [--out evaluation/results/sus.json]
//   node evaluation/sus/calculate.js --self-test [--out evaluation/results/sus-selftest.json]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../lib/evalServer.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

export function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) {
    throw new Error('SUS requires exactly 10 answers');
  }
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const v = answers[i];
    if (!Number.isInteger(v) || v < 1 || v > 5) {
      throw new Error(`SUS answer ${i + 1} must be an integer 1..5, got ${v}`);
    }
    sum += i % 2 === 0 ? v - 1 : 5 - v;
  }
  return sum * 2.5;
}

// Bangor, Kortum & Miller (2009) empirical adjective scale.
export function adjectiveRating(score) {
  if (score >= 84.1) return 'Best Imaginable';
  if (score >= 80.8) return 'Excellent';
  if (score >= 71.1) return 'Good';
  if (score >= 51.7) return 'OK';
  if (score >= 25.0) return 'Poor';
  return 'Worst Imaginable';
}

const round2 = (x) => Math.round(x * 100) / 100;

function summarizeGroup(rows) {
  if (!rows.length) {
    return { participants: 0, meanSus: null, sdSus: null, medianSus: null, minSus: null, maxSus: null, adjective: null, taskCompletionRatePct: null };
  }
  const scores = rows.map((r) => r.score).sort((a, b) => a - b);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((s, x) => s + (x - mean) ** 2, 0) / scores.length;
  const mid = Math.floor(scores.length / 2);
  const median = scores.length % 2 === 1 ? scores[mid] : (scores[mid - 1] + scores[mid]) / 2;

  const taskFlags = rows.flatMap((r) => (Array.isArray(r.tasksCompleted) ? r.tasksCompleted : []));
  const taskPct = taskFlags.length
    ? round2((taskFlags.filter(Boolean).length / taskFlags.length) * 100)
    : null;

  return {
    participants: rows.length,
    meanSus: round2(mean),
    sdSus: round2(Math.sqrt(variance)),
    medianSus: round2(median),
    minSus: scores[0],
    maxSus: scores.at(-1),
    adjective: adjectiveRating(mean),
    taskCompletionRatePct: taskPct,
  };
}

export function evaluateSus(input) {
  const list = input.participants ?? [];
  const scored = list.map((p, idx) => {
    const score = susScore(p.answers);
    return {
      participantId: p.participantId ?? `P${idx + 1}`,
      group: p.group ?? 'customer',
      language: p.language ?? 'en',
      tasksCompleted: p.tasksCompleted ?? [],
      score,
      adjective: adjectiveRating(score),
    };
  });

  return {
    status: scored.length > 0 ? 'completed' : 'awaiting_human_participants',
    overall: summarizeGroup(scored),
    byGroup: {
      customer: summarizeGroup(scored.filter((r) => r.group === 'customer')),
      provider: summarizeGroup(scored.filter((r) => r.group === 'provider')),
    },
    participants: scored,
  };
}

function runSelfTest() {
  assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
  assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
  assert.equal(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]), 75);
  assert.equal(adjectiveRating(85), 'Best Imaginable');
  assert.equal(adjectiveRating(82), 'Excellent');
  assert.equal(adjectiveRating(75), 'Good');
  assert.equal(adjectiveRating(60), 'OK');
  assert.equal(adjectiveRating(30), 'Poor');
  assert.equal(adjectiveRating(15), 'Worst Imaginable');

  const sample = evaluateSus({
    participants: [
      { participantId: 'TEST-1', group: 'customer', tasksCompleted: [true, true, true], answers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2] },
      { participantId: 'TEST-2', group: 'provider', tasksCompleted: [true, false, true], answers: [5, 1, 5, 1, 5, 1, 5, 1, 5, 1] },
    ],
  });
  assert.equal(sample.overall.meanSus, 87.5);
  assert.equal(sample.byGroup.customer.taskCompletionRatePct, 100);
  assert.equal(sample.byGroup.provider.taskCompletionRatePct, 66.67);

  return {
    script: 'evaluation/sus/calculate.js',
    mode: 'self-test',
    ranAt: new Date().toISOString(),
    note: 'Deterministic mathematical unit verification only (NOT human usability study data, R8.1).',
    assertions: {
      maxScoreCheck: 100,
      minScoreCheck: 0,
      neutralScoreCheck: 50,
      fixtureMeanSus: sample.overall.meanSus,
      fixtureAdjective: sample.overall.adjective,
    },
    passed: true,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (args['self-test']) {
    const report = runSelfTest();
    const outFile = path.resolve(args.out ?? path.join(root, 'evaluation', 'results', 'sus-selftest.json'));
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`SUS self-test passed (fixture mean=${report.assertions.fixtureMeanSus} ${report.assertions.fixtureAdjective}). Saved: ${path.relative(root, outFile)}`);
  } else {
    const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const inFile = path.resolve(positional[0] ?? path.join(here, 'responses.template.json'));
    const outFile = path.resolve(args.out ?? path.join(root, 'evaluation', 'results', 'sus.json'));
    const input = JSON.parse(fs.readFileSync(inFile, 'utf8'));
    const result = {
      script: 'evaluation/sus/calculate.js',
      ranAt: new Date().toISOString(),
      inputFile: path.relative(root, inFile).split(path.sep).join('/'),
      ...evaluateSus(input),
    };
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`SUS evaluation status=${result.status} (participants=${result.overall.participants})`);
    if (result.status === 'completed') {
      console.log(`- Overall: mean=${result.overall.meanSus} (${result.overall.adjective}), tasks=${result.overall.taskCompletionRatePct}%`);
    }
    console.log(`Saved: ${path.relative(root, outFile)}`);
  }
}
