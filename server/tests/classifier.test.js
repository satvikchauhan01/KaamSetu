// Problem classifier, paper Section VI-C: text handling, M1 keywords, M2 TF-IDF +
// logistic regression, the M3 adapter (with a fake client) and the API flow.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY_8AM, appWithClock } from './helpers/booking.js';
import { CATEGORIES } from '../src/config/constants.js';
import { HIDDEN_NUMBER } from '../src/utils/redact.js';
import { charNgrams, normalize, scriptOf } from '../src/modules/classifier/text.js';
import { classifyKeywords } from '../src/modules/classifier/keywords.js';
import { fitVectorizer, indexVocab, vectorize } from '../src/modules/classifier/tfidf.js';
import { fitM2, m2FromJson, m2ToJson, predictM2, shippedM2 } from '../src/modules/classifier/m2.js';
import { classifyLlm, M3_SCHEMA } from '../src/modules/classifier/m3.llm.js';
import { classifyText } from '../src/modules/classifier/classifier.service.js';
import { Classification } from '../src/modules/classifier/classification.model.js';

const { app, clock } = appWithClock();
before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
});

const classify = (text, agent = request(app)) => agent.post('/api/v1/classify').send({ text });

test('normalisation treats common phone spellings as the same text', () => {
  assert.equal(normalize('  Paani ka NAL!!  tapak raha'), 'pani ka nal tapak raha');
  assert.equal(normalize('दरवाज़ा'), normalize('दरवाजा'), 'nukta is ignored');
  assert.equal(normalize('पूँछ'), normalize('पूंछ'), 'chandrabindu and anusvara are the same');
  assert.equal(scriptOf('नल leak'), 'mixed');
  assert.equal(scriptOf('नल'), 'devanagari');
});

test('character n-grams follow scikit-learn char_wb (2 to 5)', () => {
  assert.deepEqual(charNgrams('ab'), [' a', 'ab', 'b ', ' ab', 'ab ', ' ab ']);
  assert.ok(charNgrams('pani nal').includes(' nal '), 'each word is padded on its own');
  assert.ok(!charNgrams('pani nal').some((g) => g.includes('i n')), 'no n-gram crosses a word boundary');
});

test('M1 keywords understand English, Hinglish and Hindi', () => {
  assert.equal(classifyKeywords('kitchen ka nal tapak raha hai').category, 'plumber');
  assert.equal(classifyKeywords('AC thanda nahi kar raha').category, 'ac_repair');
  assert.equal(classifyKeywords('स्टोर में चूहे आ गए').category, 'pest_control', 'Hindi stems match other word endings');
  assert.equal(classifyKeywords('acid on the floor').category, null, 'short keywords such as "ac" match whole words only');
  const none = classifyKeywords('hello there');
  assert.equal(none.category, null);
  assert.equal(none.confidence, 0);
});

test('TF-IDF vectors are l2-normalised and ignore unseen n-grams', () => {
  const v = indexVocab(fitVectorizer(['tap leak', 'fan spark', 'tap broken']));
  const x = vectorize('tap leak', v);
  assert.ok(Math.abs(x.val.reduce((s, a) => s + a * a, 0) - 1) < 1e-9);
  assert.deepEqual(vectorize('zzzz', v), { idx: [], val: [] });
});

test('M2 learns a tiny dataset and survives saving and loading', () => {
  const rows = [
    ...['tap leaking', 'pipe burst', 'nal tapak raha', 'drain blocked'].map((text) => ({ text, category: 'plumber' })),
    ...['fan not working', 'switch sparking', 'pankha band hai', 'light fuse'].map((text) => ({ text, category: 'electrician' })),
  ];
  const model = fitM2(rows, { epochs: 200 });
  for (const r of rows) assert.equal(predictM2(r.text, model).category, r.category, r.text);
  const loaded = m2FromJson(m2ToJson(model));
  assert.equal(predictM2('the tap is leaking', loaded).category, 'plumber');
  assert.equal(predictM2('qqqq', loaded), null, 'no known n-gram: nothing to say');
  const other = { ...m2ToJson(model), classes: ['plumber'] };
  assert.throws(() => m2FromJson(other), /different list of categories/);
});

test('the shipped M2 model loads and covers all ten categories', () => {
  const model = shippedM2();
  assert.ok(model, 'model/m2.json is present (run evaluation/classifier/train.js)');
  assert.deepEqual(model.classes, [...CATEGORIES]);
  assert.equal(predictM2('AC not cooling', model).category, 'ac_repair');
});

function fakeClient(reply) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        create: async (body) => {
          calls.push(body);
          if (reply instanceof Error) throw reply;
          return reply;
        },
      },
    },
  };
}
const answer = (obj, stop = 'end_turn') => ({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(obj) }] });

test('M3 sends a constrained request and only accepts known categories', async () => {
  const ok = fakeClient(answer({ category: 'plumber', confidence: 0.9 }));
  const r = await classifyLlm('pipe issue, call 98765 43210', { client: ok });
  assert.deepEqual(r.category, 'plumber');
  const body = ok.calls[0];
  assert.deepEqual(body.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(body.fallbacks, 'default');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.equal(body.output_config.format.schema, M3_SCHEMA);
  assert.ok(!body.messages[0].content.includes('98765'), 'phone numbers never reach the LLM');

  assert.equal(await classifyLlm('x', { client: fakeClient(answer({ category: 'unknown', confidence: 1 })) }), null);
  assert.equal(await classifyLlm('x', { client: fakeClient(answer({ category: 'hacker', confidence: 1 })) }), null);
  assert.equal(await classifyLlm('x', { client: fakeClient(answer({ category: 'plumber', confidence: 1 }, 'max_tokens')) }), null);
  assert.equal(await classifyLlm('x', { client: fakeClient(new Error('overloaded')) }), null, 'errors fall back, never throw');
  assert.equal(await classifyLlm('x'), null, 'switched off by default: no SDK, no key needed');
});

test('an unsure M2 asks M3 when it is on, and M3 needs θ too', async () => {
  const vague = 'help me please';
  const sure = await classifyText({ text: vague }, null, clock.t, { llm: async () => ({ category: 'carpenter', confidence: 0.8, ranked: [{ category: 'carpenter', probability: 0.8 }] }) });
  assert.equal(sure.method, 'M3');
  assert.equal(sure.category, 'carpenter');
  assert.equal(sure.needsChoice, false);

  const unsure = await classifyText({ text: vague }, null, clock.t, { llm: async () => ({ category: 'carpenter', confidence: 0.3, ranked: [{ category: 'carpenter', probability: 0.3 }] }) });
  assert.equal(unsure.needsChoice, true);
  assert.equal(unsure.suggestions[0].category, 'carpenter', 'the M3 guess is offered first');
  assert.ok(unsure.suggestions.length <= 3);

  let called = false;
  await classifyText({ text: 'AC not cooling' }, null, clock.t, { llm: async () => { called = true; return null; } });
  assert.equal(called, false, 'a confident M2 answer never costs an LLM call');
});

test('POST /classify: confident answer, unsure answer and no letters at all', async () => {
  const { body: sure } = await classify('kitchen tap is leaking non stop').expect(200);
  assert.equal(sure.category, 'plumber');
  assert.equal(sure.method, 'M2');
  assert.equal(sure.needsChoice, false);
  assert.ok(sure.confidence >= 0.6);
  assert.ok(sure.suggestions.length >= 1 && sure.suggestions.length <= 3);

  const { body: vague } = await classify('help me please').expect(200);
  assert.equal(vague.category, null);
  assert.equal(vague.needsChoice, true);
  assert.equal(vague.suggestions.length, 3);

  const { body: none } = await classify('!!! 123 ???').expect(200);
  assert.equal(none.method, 'none');
  assert.equal(none.needsChoice, true);
  assert.deepEqual(none.suggestions, [], 'nothing to suggest: the app shows every category');

  await classify('a').expect(400);
  await classify('x'.repeat(501)).expect(400);
  await request(app).post('/api/v1/classify').send({ text: 'tap leak', extra: 1 }).expect(400);
});

test('descriptions are stored without phone numbers and with the user when logged in', async () => {
  const { agent } = await registerAs(app, 'customer');
  const { body } = await classify('tap leaking, call me on +91 98765-43210', agent).expect(200);
  const doc = await Classification.findById(body.id).lean();
  assert.ok(doc.text.includes(HIDDEN_NUMBER));
  assert.ok(!doc.text.includes('98765'));
  assert.ok(doc.userId, 'linked to the customer');
  const { body: plain } = await classify('tap leaking, call me on', agent).expect(200);
  assert.equal(body.confidence, plain.confidence, 'the hidden-number marker does not change the answer');
  assert.equal(doc.createdAt.getTime(), MONDAY_8AM.getTime(), 'uses the app clock');
});

test('the customer choice is saved once, by the right person, within the hour', async () => {
  const { body: guest } = await classify('help me please').expect(200);
  const choose = (id, category, agent = request(app)) => agent.post(`/api/v1/classify/${id}/choice`).send({ category });

  const { body: saved } = await choose(guest.id, 'carpenter').expect(200);
  assert.equal(saved.chosenCategory, 'carpenter');
  assert.equal((await choose(guest.id, 'plumber').expect(409)).body.error.code, 'ALREADY_CHOSEN');
  await choose(guest.id, 'gardener').expect(400);
  await choose('64b000000000000000000000', 'plumber').expect(404);

  const { agent: owner } = await registerAs(app, 'customer');
  const { agent: other } = await registerAs(app, 'customer');
  const { body: mine } = await classify('tap leaking badly', owner).expect(200);
  await choose(mine.id, 'plumber', other).expect(404);
  await choose(mine.id, 'plumber').expect(404); // a guest cannot answer a customer's record

  clock.advanceMinutes(61);
  assert.equal((await choose(mine.id, 'plumber', owner).expect(409)).body.error.code, 'CHOICE_EXPIRED');
});

test('two clicks on a suggestion at once save a single choice', async () => {
  const { body } = await classify('help me please').expect(200);
  const results = await Promise.all(['carpenter', 'plumber'].map((category) =>
    request(app).post(`/api/v1/classify/${body.id}/choice`).send({ category })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});
