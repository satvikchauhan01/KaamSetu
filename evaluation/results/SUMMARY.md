# Phase 10 Evaluation Results Summary

Every number in this file is quoted strictly from the saved JSON outputs in `evaluation/results/` (Rule Book R8.1).

**Test environment** (from `concurrency.json` and `latency.json`):
- OS / Hardware: Windows_NT 10.0.26300 (x64), AMD Ryzen 7 5800HS (16 cores), 15.4 GB RAM
- Runtime: Node.js `v22.16.0`, MongoDB `8.3.17` single-node replica set (`docker-27018`, dedicated `kaamsetu_eval` database)

---

## 1. Booking Correctness under Concurrency (Paper Table VII)

Source: [concurrency.json](concurrency.json) (`50` trials × `100` parallel requests per trial, `RATE_LIMIT_ENABLED=false`).

| Mode | Trials | Requests / trial | Avg. successful bookings / trial | Min–Max success | Trials with double booking | Slot-lock invariants held |
|---|---:|---:|---:|---:|---:|---|
| Naive check-then-insert | 50 | 100 | 94.26 | 52–100 | 50 / 50 (100%) | — (no locks) |
| KaamSetu slot locks (same unit) | 50 | 100 | 1 | 1–1 | 0 / 50 (0%) | Yes (`true`) |
| KaamSetu slot locks (overlapping lengths) | 50 | 100 | 1 | 1–1 | 0 / 50 (0%) | Yes (`true`) |

Across all 100 trials of the two KaamSetu slot-lock modes (10,000 parallel HTTP booking requests total), exactly 1 booking succeeded per trial, 99 failed with `409 SLOT_TAKEN`, 0 unexpected errors occurred, and every `slot_locks` invariant held.

---

## 2. API Performance under Load (Paper Table VIII)

Source: [latency.json](latency.json) (`50` concurrent workers, `200` requests per endpoint, `47` seeded verified Pune providers, plain Node HTTP runner instead of k6, `RATE_LIMIT_ENABLED=false`, M3 off).

| Endpoint | Method & Path | Requests | p50 (ms) | p95 (ms) | Mean (ms) | Error rate (%) | Throughput (req/s) |
|---|---|---:|---:|---:|---:|---:|---:|
| Search and rank providers | `GET /api/v1/providers/search` | 200 | 429.16 | 809.62 | 501.22 | 0% | 96.51 |
| Create booking | `POST /api/v1/bookings` | 200 | 1166.43 | 2643.42 | 1304.21 | 0% | 34.59 |
| Update booking status (accept) | `POST /api/v1/bookings/:id/accept` | 200 | 1068.68 | 2682.11 | 1209.19 | 0% | 37.51 |
| Classify problem text | `POST /api/v1/classify` | 200 | 162.08 | 228.05 | 172.68 | 0% | 283.64 |

---

## 3. Problem Classifier on Held-Out Test Split (Paper Table IX)

Source: [classifier.json](classifier.json).

> **Important (R8.1):** Evaluated on the `60`-row held-out test split (`20` English, `20` Hinglish, `20` Hindi; `2` per category per language) of `evaluation/classifier/data/starter.developer.jsonl` (`480` rows total, stratified seed `20261206`). **This dataset was written by the project developer, not collected from real users.** Because the same developer also wrote M1's keyword lists, M1 and M2 results here are a pipeline smoke check and are optimistic compared with real customer text. M3 stayed off (`CLASSIFIER_LLM=off`).

| Method | Accuracy | Macro-F1 | English (Acc / F1) | Hinglish (Acc / F1) | Hindi (Acc / F1) | Top-3 Accuracy | Avg. time (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| M1 Keyword baseline | 80.0% (48/60) | 82.0% | 65.0% / 61.3% | 90.0% / 91.3% | 85.0% / 88.3% | 93.3% (56/60) | 0.14 |
| M2 TF-IDF + LR (shipped `m2.json`) | 81.7% (49/60) | 81.4% | 75.0% / 70.7% | 85.0% / 81.3% | 85.0% / 84.3% | 95.0% (57/60) | 0.23 |
| M3 Zero-shot LLM | off | off | off | off | off | off | — |

Confidence-gating check for M2 (`θ = 0.6`): `29` of `60` test predictions were at or above `0.6`, with `96.6%` (`28/29`) accuracy; `10` of the `11` M2 misclassifications scored below `0.6` and therefore fall into the app's suggestion-picker flow rather than auto-selecting a wrong category.

---

## 4. Ranking Quality (NDCG@5) — Tooling Ready, Human Study Pending

Sources: [ranking.json](ranking.json), [ranking-selftest.json](ranking-selftest.json).

- Status: **`awaiting_human_judgments`** (`5` Pune scenarios generated in `evaluation/ranking/study-scenarios.json` from `seed.data.js`; `0` human participant judgments collected yet).
- No human judgments were fabricated (R8.1).
- Self-test verification passed (`exactIdealOrderNdcg5 = 1`, `disjointOrderNdcg5 = 0`, `reversedOrderNdcg5 = 0.5443`, `syntheticUrgentFixtureKaamsetuNdcg5 = 1`).

---

## 5. Usability (SUS) — Form & Calculator Ready, Human Study Pending

Sources: [sus.json](sus.json), [sus-selftest.json](sus-selftest.json).

- Status: **`awaiting_human_participants`** (`0` participants surveyed yet).
- Deliverables ready for running the study: printable Markdown form ([../sus/questionnaire.md](../sus/questionnaire.md)), interactive offline HTML form ([../sus/questionnaire.html](../sus/questionnaire.html)), JSON response template ([../sus/responses.template.json](../sus/responses.template.json)), and calculator ([../sus/calculate.js](../sus/calculate.js)).
- No participant scores were fabricated (R8.1).
- Self-test verification passed (`maxScoreCheck = 100`, `minScoreCheck = 0`, `neutralScoreCheck = 50`, `fixtureMeanSus = 87.5` `Best Imaginable`).
