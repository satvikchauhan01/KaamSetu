// NDCG@k evaluation tool for KaamSetu provider ranking (paper Section VIII-D, Table X).
//
// Compares four rankers against human judgments:
//   1. nearest         (distance ascending)
//   2. highest_rating  (raw average rating descending, tie-break distance)
//   3. kaamsetu_normal (KaamSetu Stage-2 weighted score, normal profile)
//   4. kaamsetu_urgent (KaamSetu Stage-2 weighted score, urgent profile)
//
// Usage:
//   node evaluation/ranking/ndcg.js [study.json] [--k 5] [--out evaluation/results/ranking.json]
//   node evaluation/ranking/ndcg.js --self-test [--out evaluation/results/ranking-selftest.json]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RANKING_WEIGHTS } from '../../server/src/config/constants.js';
import { rankCandidates } from '../../server/src/modules/ranking/ranking.js';
import { parseArgs } from '../lib/evalServer.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

// Standard exponential DCG@k: sum_{i=0}^{k-1} (2^{rel_i} - 1) / log2(i + 2)
export function dcgAtK(relevances, k = 5) {
  let dcg = 0;
  const limit = Math.min(k, relevances.length);
  for (let i = 0; i < limit; i++) {
    const rel = relevances[i] ?? 0;
    if (rel > 0) dcg += (2 ** rel - 1) / Math.log2(i + 2);
  }
  return dcg;
}

export function ndcgAtK(rankedIds, relevanceMap, k = 5) {
  const actual = rankedIds.slice(0, k).map((id) => relevanceMap.get(id) ?? 0);
  const ideal = [...relevanceMap.values()].sort((a, b) => b - a).slice(0, k);
  const idcg = dcgAtK(ideal, k);
  if (idcg === 0) return 0;
  return dcgAtK(actual, k) / idcg;
}

export function aggregateJudgments(judgments, k = 5) {
  const totals = new Map();
  if (!judgments?.length) return totals;
  for (const j of judgments) {
    if (Array.isArray(j)) {
      j.slice(0, k).forEach((id, idx) => {
        totals.set(id, (totals.get(id) ?? 0) + (k - idx));
      });
    } else if (j && typeof j === 'object') {
      for (const [id, score] of Object.entries(j)) {
        if (typeof score !== 'number' || score < 0) throw new Error(`Invalid relevance score for ${id}`);
        totals.set(id, (totals.get(id) ?? 0) + score);
      }
    } else {
      throw new Error('Each judgment must be an ordered ID array or a { id: score } object');
    }
  }
  for (const [id, sum] of totals) totals.set(id, sum / judgments.length);
  return totals;
}

export function rankMethods(candidates, platformMean = null) {
  const nearest = [...candidates].sort((a, b) => a.distanceKm - b.distanceKm).map((c) => c.id);
  const highestRating = [...candidates]
    .sort((a, b) => {
      const ra = a.ratingCount ? a.ratingSum / a.ratingCount : 0;
      const rb = b.ratingCount ? b.ratingSum / b.ratingCount : 0;
      return rb - ra || a.distanceKm - b.distanceKm;
    })
    .map((c) => c.id);
  const kaamsetuNormal = rankCandidates(candidates, DEFAULT_RANKING_WEIGHTS.normal, { platformMean }).map((c) => c.id);
  const kaamsetuUrgent = rankCandidates(candidates, DEFAULT_RANKING_WEIGHTS.urgent, { platformMean }).map((c) => c.id);
  return { nearest, highest_rating: highestRating, kaamsetu_normal: kaamsetuNormal, kaamsetu_urgent: kaamsetuUrgent };
}

const round4 = (x) => Math.round(x * 10000) / 10000;

export function evaluateStudy(study, k = 5) {
  const scenarios = study.scenarios ?? [];
  const platformMean = study.platformMean ?? null;
  const methodKeys = ['nearest', 'highest_rating', 'kaamsetu_normal', 'kaamsetu_urgent'];

  const perScenario = scenarios.map((sc) => {
    const rankings = rankMethods(sc.candidates, platformMean);
    const judgmentCount = sc.judgments?.length ?? 0;
    const relevanceMap = aggregateJudgments(sc.judgments, k);
    const ndcg = judgmentCount > 0
      ? Object.fromEntries(methodKeys.map((m) => [m, round4(ndcgAtK(rankings[m], relevanceMap, k))]))
      : null;
    return {
      id: sc.id,
      title: sc.title,
      urgent: Boolean(sc.urgent),
      candidateCount: sc.candidates.length,
      judgmentCount,
      rankingsTop5: Object.fromEntries(methodKeys.map((m) => [m, rankings[m].slice(0, k)])),
      ndcgAtK: ndcg,
    };
  });

  const scored = perScenario.filter((s) => s.ndcgAtK !== null);
  const meanFor = (subset, method) => {
    if (!subset.length) return null;
    return round4(subset.reduce((sum, s) => sum + s.ndcgAtK[method], 0) / subset.length);
  };

  const normalScenarios = scored.filter((s) => !s.urgent);
  const urgentScenarios = scored.filter((s) => s.urgent);

  return {
    status: scored.length === scenarios.length && scored.length > 0
      ? 'completed'
      : scored.length > 0 ? 'partial' : 'awaiting_human_judgments',
    k,
    totalScenarios: scenarios.length,
    scoredScenarios: scored.length,
    totalJudgments: perScenario.reduce((s, x) => s + x.judgmentCount, 0),
    tableX: Object.fromEntries(methodKeys.map((m) => [m, {
      normal: meanFor(normalScenarios, m),
      urgent: meanFor(urgentScenarios, m),
      overall: meanFor(scored, m),
    }])),
    scenarios: perScenario,
  };
}

function runSelfTest() {
  const rel = new Map([['a', 5], ['b', 4], ['c', 3], ['d', 2], ['e', 1]]);
  assert.equal(ndcgAtK(['a', 'b', 'c', 'd', 'e'], rel, 5), 1);
  assert.equal(ndcgAtK(['x', 'y', 'z'], rel, 5), 0);
  const reversed = ndcgAtK(['e', 'd', 'c', 'b', 'a'], rel, 5);
  assert.ok(reversed > 0 && reversed < 1, 'reversed order should score strictly between 0 and 1');

  const agg = aggregateJudgments([['a', 'b', 'c', 'd', 'e'], ['a', 'c', 'b', 'd', 'e']], 5);
  assert.equal(agg.get('a'), 5);
  assert.equal(agg.get('b'), 3.5);
  assert.equal(agg.get('c'), 3.5);

  const syntheticStudy = {
    platformMean: 4.0,
    scenarios: [{
      id: 'self-test-urgent',
      title: 'Mathematical self-test fixture (not human data)',
      urgent: true,
      candidates: [
        { id: 'far_slow', distanceKm: 9, serviceRadiusKm: 10, ratingSum: 20, ratingCount: 5, pricePaise: 50000, reliability: { acceptanceRate: 0.8, cancellationRate: 0.1 }, hoursToSlot: 24, experienceYears: 2 },
        { id: 'near_fast', distanceKm: 1, serviceRadiusKm: 10, ratingSum: 24, ratingCount: 5, pricePaise: 30000, reliability: { acceptanceRate: 0.95, cancellationRate: 0.02 }, hoursToSlot: 0.5, experienceYears: 8 },
        { id: 'mid', distanceKm: 4, serviceRadiusKm: 10, ratingSum: 22, ratingCount: 5, pricePaise: 35000, reliability: { acceptanceRate: 0.9, cancellationRate: 0.05 }, hoursToSlot: 4, experienceYears: 5 },
      ],
      judgments: [['near_fast', 'mid', 'far_slow']],
    }],
  };
  const evaluated = evaluateStudy(syntheticStudy, 5);
  assert.equal(evaluated.tableX.kaamsetu_urgent.urgent, 1);
  return {
    script: 'evaluation/ranking/ndcg.js',
    mode: 'self-test',
    ranAt: new Date().toISOString(),
    note: 'Deterministic mathematical unit verification only (NOT human user study data, R8.1).',
    assertions: {
      exactIdealOrderNdcg5: 1,
      disjointOrderNdcg5: 0,
      reversedOrderNdcg5: round4(reversed),
      syntheticUrgentFixtureKaamsetuNdcg5: evaluated.tableX.kaamsetu_urgent.urgent,
    },
    passed: true,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const k = Number(args.k ?? 5);
  if (args['self-test']) {
    const report = runSelfTest();
    const outFile = path.resolve(args.out ?? path.join(root, 'evaluation', 'results', 'ranking-selftest.json'));
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`NDCG@${k} self-test passed (reversed=${report.assertions.reversedOrderNdcg5}). Saved: ${path.relative(root, outFile)}`);
  } else {
    const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const inFile = path.resolve(positional[0] ?? path.join(here, 'study-scenarios.json'));
    const outFile = path.resolve(args.out ?? path.join(root, 'evaluation', 'results', 'ranking.json'));
    const study = JSON.parse(fs.readFileSync(inFile, 'utf8'));
    const result = {
      script: 'evaluation/ranking/ndcg.js',
      ranAt: new Date().toISOString(),
      inputFile: path.relative(root, inFile).split(path.sep).join('/'),
      ...evaluateStudy(study, k),
    };
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`Ranking NDCG@${k} status=${result.status} (scenarios=${result.totalScenarios}, judgments=${result.totalJudgments})`);
    if (result.status !== 'awaiting_human_judgments') {
      for (const [method, scores] of Object.entries(result.tableX)) {
        console.log(`- ${method.padEnd(16)} normal=${scores.normal ?? 'n/a'}  urgent=${scores.urgent ?? 'n/a'}  overall=${scores.overall ?? 'n/a'}`);
      }
    }
    console.log(`Saved: ${path.relative(root, outFile)}`);
  }
}
