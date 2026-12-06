// The classification flow of paper VI-C:
//   M2 (shipped model) -> if below θ and M3 is on, M3 -> otherwise the customer
//   picks from the top 3. M1 keywords stand in for M2 only when the model file
//   is missing or the text has nothing M2 has seen.
import {
  CLASSIFIER_CHOICE_MINUTES, CLASSIFIER_SUGGESTIONS, CLASSIFIER_THRESHOLD,
} from '../../config/constants.js';
import { AppError, notFound } from '../../utils/errors.js';
import { HIDDEN_EMAIL, HIDDEN_NUMBER, redactContacts } from '../../utils/redact.js';
import { Classification } from './classification.model.js';
import { classifyKeywords } from './keywords.js';
import { predictM2, shippedM2 } from './m2.js';
import { classifyLlm, llmEnabled } from './m3.llm.js';
import { normalize, scriptOf } from './text.js';

const round3 = (x) => Math.round(x * 1000) / 1000;

function builtIn(text) {
  const model = shippedM2();
  const m2 = model ? predictM2(text, model) : null;
  if (m2) return { ...m2, method: 'M2' };
  const m1 = classifyKeywords(text);
  return m1.category ? { ...m1, method: 'M1' } : null;
}

// Top-k categories with a non-zero score, the M3 answer (if any) first.
function topSuggestions(...results) {
  const seen = new Set();
  const out = [];
  for (const r of results.filter(Boolean)) {
    for (const s of r.ranked) {
      if (s.probability <= 0 || seen.has(s.category)) continue;
      seen.add(s.category);
      out.push({ category: s.category, probability: round3(s.probability) });
    }
  }
  return out.slice(0, CLASSIFIER_SUGGESTIONS);
}

// `llm` is injectable for tests; by default it is M3 when switched on, else nothing.
export async function classifyText({ text }, user, now, { llm = llmEnabled() ? classifyLlm : null } = {}) {
  // Phone numbers and e-mails never reach storage or the LLM (EC-50). The stored
  // text keeps the "[number hidden ...]" marker; the models see the words only,
  // because the marker's own words would drown a short description.
  const clean = redactContacts(text.trim()).text;
  const words = [HIDDEN_NUMBER, HIDDEN_EMAIL].reduce((t, marker) => t.split(marker).join(' '), clean);
  const hasLetters = normalize(words).replace(/\d/g, '').trim().length > 0;

  let result = hasLetters ? builtIn(words) : null;
  let accepted = Boolean(result && result.confidence >= CLASSIFIER_THRESHOLD);
  let m3 = null;
  if (!accepted && hasLetters && llm) {
    m3 = await llm(words);
    if (m3 && m3.confidence >= CLASSIFIER_THRESHOLD) {
      result = { ...m3, method: 'M3' };
      accepted = true;
    }
  }

  const suggestions = topSuggestions(m3, result);
  const doc = await Classification.create({
    text: clean,
    script: hasLetters ? scriptOf(words) : 'none',
    method: result?.method ?? 'none',
    category: accepted ? result.category : null,
    confidence: round3(result?.confidence ?? 0),
    suggestions,
    userId: user?.id,
    createdAt: now,
  });
  return {
    id: String(doc._id),
    category: doc.category,
    confidence: doc.confidence,
    method: doc.method,
    needsChoice: !accepted,
    suggestions,
  };
}

// Records the category the customer settled on, whether they confirmed the
// classifier's answer, picked a suggestion or chose another category. Once only.
export async function recordChoice(id, { category }, user, now) {
  const doc = await Classification.findById(id).lean();
  // A guest's record can be answered by the same browser session only through its id;
  // a logged-in customer's record only by that customer.
  if (!doc || (doc.userId && String(doc.userId) !== user?.id)) throw notFound('Classification');
  if (doc.chosenCategory) throw new AppError(409, 'ALREADY_CHOSEN', 'A category was already chosen for this description');
  if (now - doc.createdAt > CLASSIFIER_CHOICE_MINUTES * 60 * 1000) {
    throw new AppError(409, 'CHOICE_EXPIRED', 'This description is too old; please describe the problem again');
  }
  // The filter makes a double click safe: only one of two parallel requests can win.
  const updated = await Classification.findOneAndUpdate(
    { _id: id, chosenCategory: { $exists: false } },
    { $set: { chosenCategory: category, chosenAt: now } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new AppError(409, 'ALREADY_CHOSEN', 'A category was already chosen for this description');
  return { id: String(updated._id), category: updated.category, chosenCategory: updated.chosenCategory };
}
