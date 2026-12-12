/* =====================================================================
   TESTS: SEARCHING THE MAGIC RULES (/rules-search)
   Uses the test database, a PRETEND rules helper (nothing is started) and
   a PRETEND AI (nothing is sent to Cloudflare).
   ===================================================================== */

import { jest } from '@jest/globals';
import request from 'supertest';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';
import { RULES_PER_PERSON_DAILY, takeRulesTurn } from '../../utils/answer.js';

// A pretend helper that knows one keyword, and can be made to say it isn't ready
class RulesDown extends Error {}
let helperReady = true;
const callOracle = jest.fn(async (tool, args) => {
  if (!helperReady) throw new RulesDown('still loading');
  if (tool === 'get_keyword' && args.name === 'trample') return '# Trample\nType: ability | Section: 702.19\n\nTrample lets extra damage carry over.';
  return '';
});
jest.unstable_mockModule('../../utils/rulesOracle.js', () => ({
  RulesDown, callOracle, warmUpRules: () => {}, closeRules: async () => {},
}));
const { default: app } = await import('../../app.js');

// Stand in for Cloudflare: the "pick the words" call says trample, the "write the answer" call gives a cited answer
const realFetch = globalThis.fetch;
const before = { id: process.env.CF_AI_ACCOUNT_ID, token: process.env.CF_AI_TOKEN };
let writerGot = '';
beforeAll(connectTestDb);
beforeEach(() => {
  helperReady = true;
  writerGot = '';
  process.env.CF_AI_ACCOUNT_ID = 'test-account';
  process.env.CF_AI_TOKEN = 'test-token';
  globalThis.fetch = async (url, options) => {
    const { messages } = JSON.parse(options.body);
    const asked = messages.map((m) => m.content).join(' ');
    const picking = /list up to/.test(asked);
    if (!picking) writerGot = asked;
    return { ok: true, status: 200, json: async () => ({ result: { response: picking ? 'trample' : 'Extra damage carries over. (rule 702.19)\nSOURCE: 1' } }) };
  };
});
afterEach(clearTestDb);
afterAll(async () => {
  globalThis.fetch = realFetch;
  for (const [name, value] of [['CF_AI_ACCOUNT_ID', before.id], ['CF_AI_TOKEN', before.token]]) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  await disconnectTestDb();
});

const ask = (user, question) => request(app).post('/rules-search').set('Authorization', bearer(user)).send({ question });

test('needs a sign-in', async () => {
  expect((await request(app).post('/rules-search').send({ question: 'trample' })).status).toBe(401);
});

test('an empty or very long question is refused', async () => {
  const user = await makeUser();
  expect((await ask(user, '   ')).status).toBe(400);
  expect((await ask(user, 'x'.repeat(301))).status).toBe(400);
});

test('a rules question gets an answer that names the rule it came from, and the matching rule text', async () => {
  const res = await ask(await makeUser(), 'What does trample do?');
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({
    answer: 'Extra damage carries over. (rule 702.19)', covered: true, source: { title: 'Keyword: Trample (rule 702.19)' },
  });
  expect(res.body.results[0]).toMatchObject({ title: 'Keyword: Trample (rule 702.19)', text: expect.stringContaining('carry over') });
  // It also says how many written answers are left today (this one is used)
  expect(res.body.left).toEqual({ left: RULES_PER_PERSON_DAILY - 1, sharedUp: false });
  // The AI was given the rules text, not the app's Help
  expect(writerGot).toMatch(/Rules text/);
  expect(writerGot).not.toMatch(/Help text/);
});

test('a helper that is not ready gives a plain "try again" message', async () => {
  helperReady = false;
  const res = await ask(await makeUser(), 'trample');
  expect(res.status).toBe(503);
  expect(res.body.error).toMatch(/try again/i);
});

test('after ten written answers in a day, the rules still come back but no answer is written', async () => {
  const user = await makeUser();
  // (use up the day's turns directly: a real person can only send 10 questions a minute)
  for (let i = 0; i < RULES_PER_PERSON_DAILY; i++) expect(takeRulesTurn(String(user.id))).toBe(true);
  const res = await ask(user, 'trample');
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ answer: null, covered: null });
  expect(res.body.results.length).toBeGreaterThan(0);
});

test('/answers-left needs a sign-in and shows each search\'s count without using a turn', async () => {
  expect((await request(app).get('/answers-left')).status).toBe(401);
  const user = await makeUser();
  const read = () => request(app).get('/answers-left').set('Authorization', bearer(user));
  const first = await read();
  expect(first.status).toBe(200);
  expect(first.body.rules).toEqual({ left: RULES_PER_PERSON_DAILY, sharedUp: false });
  expect(first.body.help.left).toBeGreaterThan(0);
  // Reading twice changes nothing; asking a question does
  expect((await read()).body.rules.left).toBe(RULES_PER_PERSON_DAILY);
  await ask(user, 'What does trample do?');
  expect((await read()).body.rules.left).toBe(RULES_PER_PERSON_DAILY - 1);
});
