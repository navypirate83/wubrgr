/* =====================================================================
   TESTS: THE COMBO CHECK (/combos and utils/spellbook.js)
   A fake Commander Spellbook stands in for the real one (these tests
   never touch the internet), so we can count how often it is asked.
   The things to prove: only logged-in people get in, only two-card combos
   with nothing else needed are kept, the answer is remembered, odd input
   is turned away before anyone is asked, and their troubles (a 429, no
   reply) become plain answers. Every card name below is a real card.
   ===================================================================== */

import express from 'express';
import request from 'supertest';
import app from '../../app.js';
import { requireAuth } from '../../middleware/auth.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { createCombosRouter } from '../../routes/combos.js';
import { createSpellbook } from '../../utils/spellbook.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

// A combo the way Commander Spellbook sends it (with the parts we never use left out)
const variant = (id, names, extra = {}) => ({
  id,
  uses: names.map((name) => ({ card: { name }, quantity: 1 })),
  requires: [],
  produces: [{ feature: { name: 'Win the game' } }],
  status: 'OK',
  spoiler: false,
  popularity: 10,
  ...extra,
});

// A fake Commander Spellbook: answers with the given combos, and counts the questions
function fakeFetch(included, status = 200, headers = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { status, ok: status >= 200 && status < 300, headers: { get: (name) => headers[name.toLowerCase()] ?? null }, json: async () => ({ results: { included } }) };
  };
  fn.calls = calls;
  return fn;
}

function appWith(fetchFn, limit = 1000) {
  const mini = express();
  mini.use(express.json());
  mini.use('/combos', requireAuth, createCombosRouter(createSpellbook({ fetchFn, sleep: async () => {} }), limit));
  mini.use(errorHandler);
  return mini;
}

async function signedIn(fetchFn, limit) {
  const user = await makeUser();
  const mini = appWith(fetchFn, limit);
  const auth = bearer(user);
  return { post: (body) => request(mini).post('/combos').set('Authorization', auth).send(body) };
}

test('only logged-in people can use the combo check', async () => {
  expect((await request(app).post('/combos').send({ cards: ['Sol Ring'] })).status).toBe(401);
});

test('keeps only two-card combos that need nothing else', async () => {
  const fetchFn = fakeFetch([
    variant('1-2', ["Thassa's Oracle", 'Demonic Consultation']),
    variant('3-4-5', ['A', 'B', 'C']),
    variant('6-7', ['Kiki-Jiki, Mirror Breaker', 'Zealous Conscripts'], { requires: [{ template: { name: 'a creature' } }] }),
    variant('8-9', ['Spoiler One', 'Spoiler Two'], { spoiler: true }),
    variant('10-11', ['Broken One', 'Broken Two'], { status: 'DRAFT' }),
  ]);
  const { post } = await signedIn(fetchFn);
  const res = await post({ cards: ["Thassa's Oracle", 'Demonic Consultation', 'Sol Ring'], commanders: [] });
  expect(res.status).toBe(200);
  expect(res.body.combos).toEqual([{ id: '1-2', cards: ['Demonic Consultation', "Thassa's Oracle"], produces: ['Win the game'], url: 'https://commanderspellbook.com/combo/1-2/' }]);
  expect(res.body.stale).toBe(false);
});

test('sends one request with a User-Agent that names us, and remembers the answer', async () => {
  const fetchFn = fakeFetch([variant('1-2', ['Tainted Pact', "Thassa's Oracle"])]);
  const { post } = await signedIn(fetchFn);
  await post({ cards: ["Thassa's Oracle", 'Tainted Pact'] });
  // The same deck in another order is the same question
  await post({ cards: ['Tainted Pact', "Thassa's Oracle", 'Tainted Pact'] });
  expect(fetchFn.calls).toHaveLength(1);
  expect(fetchFn.calls[0].url).toBe('https://backend.commanderspellbook.com/find-my-combos');
  expect(fetchFn.calls[0].init.headers['User-Agent']).toMatch(/^WUBRGr\//);
  expect(JSON.parse(fetchFn.calls[0].init.body).main).toEqual([{ card: 'Tainted Pact', quantity: 1 }, { card: "Thassa's Oracle", quantity: 1 }]);
});

test('odd input is turned away before Commander Spellbook is asked', async () => {
  const fetchFn = fakeFetch([]);
  const { post } = await signedIn(fetchFn);
  const bad = [{}, { cards: [] }, { cards: 'Sol Ring' }, { cards: [1] }, { cards: ['x'.repeat(201)] }, { cards: ['Sol Ring'], commanders: 'Atraxa' },
    { cards: ['Sol Ring'], commanders: ['a', 'b', 'c', 'd', 'e'] }, { cards: Array.from({ length: 401 }, (_, i) => `Card ${i}`) }];
  for (const body of bad) expect((await post(body)).status).toBe(400);
  expect(fetchFn.calls).toHaveLength(0);
});

test('a 429 becomes a plain "busy" answer, and we then stop asking for at least 5 minutes', async () => {
  const fetchFn = fakeFetch([], 429, { 'retry-after': '30' });
  const { post } = await signedIn(fetchFn);
  const first = await post({ cards: ['Sol Ring'] });
  expect(first.status).toBe(503);
  expect(first.headers['retry-after']).toBe('300');
  const second = await post({ cards: ['Mana Crypt'] });
  expect(second.status).toBe(503);
  expect(fetchFn.calls).toHaveLength(1);
});

test('no reply at all becomes a plain answer, and an older answer is used when there is one', async () => {
  let up = true;
  const good = fakeFetch([variant('1-2', ['Tainted Pact', "Thassa's Oracle"])]);
  let time = 0;
  const spellbook = createSpellbook({ fetchFn: async (...a) => { if (!up) throw new Error('down'); return good(...a); }, now: () => time, sleep: async () => {} });
  const mini = express();
  mini.use(express.json());
  mini.use('/combos', requireAuth, createCombosRouter(spellbook, 1000));
  mini.use(errorHandler);
  const auth = bearer(await makeUser());
  const ask = (cards) => request(mini).post('/combos').set('Authorization', auth).send({ cards });

  up = false;
  expect((await ask(['Sol Ring'])).status).toBe(502);
  up = true;
  expect((await ask(["Thassa's Oracle", 'Tainted Pact'])).body.combos).toHaveLength(1);
  // Seven hours later the answer is too old to trust, but Commander Spellbook is down: the old one is used
  time = 7 * 3600000;
  up = false;
  const old = await ask(["Thassa's Oracle", 'Tainted Pact']);
  expect(old.status).toBe(200);
  expect(old.body.stale).toBe(true);
  expect(old.body.combos).toHaveLength(1);
});

test('each person has a limit per minute', async () => {
  const { post } = await signedIn(fakeFetch([]), 2);
  expect((await post({ cards: ['a'] })).status).toBe(200);
  expect((await post({ cards: ['b'] })).status).toBe(200);
  expect((await post({ cards: ['c'] })).status).toBe(429);
});

// Our own speed limit is below Commander Spellbook's: at most 50 requests a minute, whoever is asking
test('at most 50 requests a minute are sent, then it is "busy" without asking them', async () => {
  const fetchFn = fakeFetch([]);
  let time = 0;
  const spellbook = createSpellbook({ fetchFn, now: () => time, sleep: async () => {} });
  for (let i = 0; i < 50; i += 1) await spellbook.twoCardCombos([], [`Card ${i}`]);
  expect(fetchFn.calls).toHaveLength(50);
  await expect(spellbook.twoCardCombos([], ['One too many'])).rejects.toMatchObject({ status: 429 });
  expect(fetchFn.calls).toHaveLength(50);
  // A minute later there is room again
  time = 61000;
  await spellbook.twoCardCombos([], ['Another']);
  expect(fetchFn.calls).toHaveLength(51);
});

test('requests are spaced at least 1.2 seconds apart', async () => {
  const waits = [];
  let time = 10000;
  const spellbook = createSpellbook({ fetchFn: fakeFetch([]), now: () => time, sleep: async (ms) => { waits.push(ms); time += ms; } });
  await spellbook.twoCardCombos([], ['A']);
  await spellbook.twoCardCombos([], ['B']);
  expect(waits).toEqual([1200]);
});

test('the same deck asked twice at once shares one request', async () => {
  const fetchFn = fakeFetch([]);
  const spellbook = createSpellbook({ fetchFn, sleep: async () => {} });
  await Promise.all([spellbook.twoCardCombos([], ['A', 'B']), spellbook.twoCardCombos([], ['B', 'A'])]);
  expect(fetchFn.calls).toHaveLength(1);
});

test('after a 429 the pause is 5 minutes, then doubles if it happens again, and starts small again after an answer', async () => {
  let time = 0;
  let status = 429;
  const fetchFn = async () => ({ status, ok: status === 200, headers: { get: () => null }, json: async () => ({ results: { included: [] } }) });
  const spellbook = createSpellbook({ fetchFn, now: () => time, sleep: async () => {} });
  await expect(spellbook.twoCardCombos([], ['A'])).rejects.toMatchObject({ status: 429, retryAfterSeconds: 300 });
  time = 301000;
  await expect(spellbook.twoCardCombos([], ['B'])).rejects.toMatchObject({ status: 429, retryAfterSeconds: 600 });
  time += 601000;
  status = 200;
  await spellbook.twoCardCombos([], ['C']);
  status = 429;
  time += 5000;
  await expect(spellbook.twoCardCombos([], ['D'])).rejects.toMatchObject({ retryAfterSeconds: 300 });
});

// The Health page's question: is Commander Spellbook answering? (never a real combo search)
describe('health', () => {
  const reply = (status, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (n) => headers[n.toLowerCase()] ?? null }, json: async () => ({}) });

  test('asks only the front page, and says ok when it answers', async () => {
    const calls = [];
    const spellbook = createSpellbook({ fetchFn: async (url, init) => { calls.push({ url, init }); return reply(200); }, sleep: async () => {} });
    expect(await spellbook.health()).toMatchObject({ status: 'ok' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://backend.commanderspellbook.com/');
    expect(calls[0].init.method).toBeUndefined();
    expect(calls[0].init.headers['User-Agent']).toMatch(/^WUBRGr\//);
  });

  test('a 429 says busy and starts the same pause, so nothing more is sent', async () => {
    const calls = [];
    const spellbook = createSpellbook({ fetchFn: async () => { calls.push(1); return reply(429); }, sleep: async () => {} });
    expect((await spellbook.health()).status).toBe('busy');
    // While paused, neither the Health page nor a real combo check asks them anything
    expect((await spellbook.health()).detail).toMatch(/paused/);
    await expect(spellbook.twoCardCombos([], ['Sol Ring'])).rejects.toMatchObject({ status: 429 });
    expect(calls).toHaveLength(1);
  });

  test('a 429 to a real combo check also makes the Health page say busy without asking', async () => {
    const calls = [];
    const spellbook = createSpellbook({ fetchFn: async () => { calls.push(1); return reply(429); }, sleep: async () => {} });
    await expect(spellbook.twoCardCombos([], ['Sol Ring'])).rejects.toMatchObject({ status: 429 });
    const h = await spellbook.health();
    expect(h.status).toBe('busy');
    expect(h.detail).toMatch(/Last real combo check: refused \(busy\)/);
    expect(calls).toHaveLength(1);
  });

  test('no answer, or a server error, says down', async () => {
    const dead = createSpellbook({ fetchFn: async () => { throw new Error('x'); }, sleep: async () => {} });
    expect((await dead.health()).status).toBe('down');
    const broken = createSpellbook({ fetchFn: async () => reply(503), sleep: async () => {} });
    expect(await broken.health()).toMatchObject({ status: 'down', detail: expect.stringMatching(/answered 503/) });
  });

  test('mentions how the last real combo check went', async () => {
    const spellbook = createSpellbook({ fetchFn: async (url) => (url.endsWith('find-my-combos') ? { ...reply(200), json: async () => ({ results: { included: [] } }) } : reply(200)), sleep: async () => {} });
    await spellbook.twoCardCombos([], ['Sol Ring']);
    expect((await spellbook.health()).detail).toMatch(/Last real combo check: worked/);
  });
});
