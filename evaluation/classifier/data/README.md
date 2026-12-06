# Classifier data

## `starter.developer.jsonl`: written by the developer, not by users

All 480 descriptions in this file were **written by the project developer** to get the classifier
started before launch. They are not collected from real customers.

- 10 categories x 3 ways of writing (English, Hinglish, Hindi in Devanagari) x 16 descriptions.
- The same person also wrote the M1 keyword lists, so M1 (and to a smaller degree M2) will look
  better on this file than on real customer text.
- **Numbers measured on this file must say so** wherever they are reported, including the paper
  (Rule Book R8.1). They are a smoke test of the pipeline, not a result about real users.
- Before the paper reports classifier accuracy as a finding, replace or extend this file with real
  descriptions: every description the app classifies is stored (collection `classifications`)
  together with the category the customer finally chose.

## Format

JSON Lines: one object per line.

```json
{"text": "kitchen ka nal tapak raha hai", "category": "plumber", "lang": "hinglish"}
```

| Field | Values |
|---|---|
| `text` | The description, as typed |
| `category` | One of the ten categories in `server/src/config/constants.js` |
| `lang` | `en`, `hinglish` (Hindi in Latin letters) or `hi` (Devanagari) |

`dataset.js` refuses the whole file if any line is broken, has an unknown category or language, or
repeats another line after normalisation, so a bad line can never be skipped quietly.

## Splits

`split.js` splits by category and language together with a fixed seed (75 / 12.5 / 12.5 for groups
of 16). The test part is not used by `train.js`; it is kept for the Phase 10 evaluation.

```
node evaluation/classifier/split.js      # print the split sizes
node evaluation/classifier/train.js      # train the shipped M2 model, save raw output in results/
```
