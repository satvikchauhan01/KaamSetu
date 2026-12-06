# Ranking Quality Evaluation (NDCG@5)

Tooling for the human ranking study described in Paper Section VIII-D (Table X).

## Files

- `scenarios.js`: Generates `study-scenarios.json` from the seeded Pune providers in `server/src/seed/seed.data.js` (5 scenarios: 3 normal, 2 urgent; up to 10 candidates each) with `judgments: []` ready for human participants.
- `ndcg.js`: Computes NDCG@5 for four rankers (`nearest`, `highest_rating`, `kaamsetu_normal`, `kaamsetu_urgent`) against human ground-truth judgments.

## Input JSON Format

```json
{
  "study": "KaamSetu Ranking Study (Paper VIII-D)",
  "platformMean": 4.2,
  "scenarios": [
    {
      "id": "sc-1-urgent-electrician",
      "title": "Urgent electrical fault in Shivajinagar",
      "category": "electrician",
      "urgent": true,
      "candidates": [
        {
          "id": "prov_1",
          "name": "Sunil P.",
          "distanceKm": 1.4,
          "serviceRadiusKm": 6,
          "ratingSum": 44,
          "ratingCount": 10,
          "pricePaise": 14900,
          "reliability": { "acceptanceRate": 0.92, "cancellationRate": 0.04, "fromPlatform": false },
          "hoursToSlot": 1.5,
          "slotLabel": "today at 10:30",
          "experienceYears": 3
        }
      ],
      "judgments": [
        ["prov_1", "prov_2", "prov_3", "prov_4", "prov_5"]
      ]
    }
  ]
}
```

### Judgment Formats

Each entry in `scenario.judgments` represents one participant's evaluation of that scenario's candidates and may be either:
1. **Ordered top-k list** (recommended): `["provA", "provB", "provC", "provD", "provE"]`, which assigns graded relevance `5, 4, 3, 2, 1` (descending from rank 1 to rank 5; unpicked candidates get `0`).
2. **Graded relevance map**: `{ "provA": 5, "provB": 4, "provC": 2 }` (non-negative numeric relevance scores).

When multiple participants judge a scenario, each candidate's ground-truth relevance is its mean score across all participants in that scenario.

## Running

```bash
# Regenerate the empty 5-scenario study template from seed.data.js
node evaluation/ranking/scenarios.js

# Run mathematical self-test (no synthetic user claims; saves verification output)
node evaluation/ranking/ndcg.js --self-test --out evaluation/results/ranking-selftest.json

# Score a completed study file (with human judgments filled in)
node evaluation/ranking/ndcg.js evaluation/ranking/study-scenarios.json --out evaluation/results/ranking.json
```
