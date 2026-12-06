# KaamSetu Evaluation (Phase 10, Paper Section VIII)

All evaluation scripts run locally with plain Node.js (no k6, no Python, no paid external API calls). Every raw JSON result is saved under `evaluation/results/` (Rule Book R8.1).

## Scripts

### 1. Booking Correctness under Concurrency (`concurrency.js`)
Compares naive check-then-insert against KaamSetu's transactional `slot_locks` unique index (both same-unit and overlapping-length races):

```bash
node evaluation/concurrency.js --trials 50 --requests 100
```

Outputs `evaluation/results/concurrency.json`.

### 2. API Performance (`latency.js`)
Benchmarks the four endpoints in Paper Table VIII (`GET /providers/search`, `POST /bookings`, `POST /bookings/:id/accept`, `POST /classify`) against 47 verified Pune providers:

```bash
node evaluation/latency.js --concurrency 50 --requests 200
```

Outputs `evaluation/results/latency.json`.

### 3. Problem Classifier (`classifier/evaluate.js`)
Evaluates M1 (keywords) and shipped M2 (TF-IDF + logistic regression) on the held-out stratified test split (`60` rows) of the **developer-written** starter set `evaluation/classifier/data/starter.developer.jsonl` (M3 LLM stays off by default):

```bash
node evaluation/classifier/evaluate.js
```

Outputs `evaluation/results/classifier.json`.

### 4. Ranking Quality (`ranking/`)
Generates the 5 Pune study scenarios (`scenarios.js`) and computes NDCG@5 (`ndcg.js`) against human participant rankings:

```bash
node evaluation/ranking/scenarios.js
node evaluation/ranking/ndcg.js --self-test
node evaluation/ranking/ndcg.js evaluation/ranking/study-scenarios.json
```

See [ranking/README.md](ranking/README.md) for the input JSON format.

### 5. System Usability Scale (`sus/`)
Provides the printable SUS & task form ([sus/questionnaire.md](sus/questionnaire.md)), interactive offline HTML form ([sus/questionnaire.html](sus/questionnaire.html)), JSON template ([sus/responses.template.json](sus/responses.template.json)), and calculator (`sus/calculate.js`):

```bash
node evaluation/sus/calculate.js --self-test
node evaluation/sus/calculate.js evaluation/sus/responses.template.json
```

## Summary

See [results/SUMMARY.md](results/SUMMARY.md), which quotes numbers strictly from the saved JSON outputs in `evaluation/results/`.
