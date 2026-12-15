/* =====================================================================
   TESTS: KEEPING THE SEARCHABLE COPY OF THE HELP UP TO DATE
   Uses the test database and a PRETEND AI (made-up numbers), so nothing is
   sent to Cloudflare and nothing costs anything.
   ===================================================================== */

import { db } from '../../db/client.js';
import { helpChunks } from '../../db/schema.js';
import { DIMENSIONS, embed } from '../../utils/embed.js';
import { checkIsDue, helpHasChanged, helpIndexStatus, msUntilMidnightUtc, readChunks, syncHelp } from '../../utils/helpIndex.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

// A pretend AI that remembers what it was asked for
function pretendAi() {
  const asked = [];
  const embedder = async (texts) => {
    asked.push(...texts);
    return texts.map(() => Array.from({ length: DIMENSIONS }, () => 0.1));
  };
  return { asked, embedder };
}

const chunk = (section, text, part = 1) => ({ topic: 'binder', section, part, title: `Title ${section}`, text });

describe('bringing the table up to date', () => {
  test('the first time, everything is sent and saved', async () => {
    const ai = pretendAi();
    const result = await syncHelp({ chunks: [chunk('a', 'one'), chunk('b', 'two')], embedder: ai.embedder });
    expect(result).toEqual({ changed: 2, removed: 0, total: 2 });
    expect(ai.asked).toEqual(['Title a. one', 'Title b. two']);
    expect((await helpIndexStatus()).chunks).toBe(2);
  });

  test('with nothing changed, nothing is sent to the AI', async () => {
    const chunks = [chunk('a', 'one')];
    await syncHelp({ chunks, embedder: pretendAi().embedder });
    const ai = pretendAi();
    expect(await syncHelp({ chunks, embedder: ai.embedder })).toEqual({ changed: 0, removed: 0, total: 1 });
    expect(ai.asked).toEqual([]);
  });

  test('only the changed chunk is sent, and a removed one is deleted', async () => {
    await syncHelp({ chunks: [chunk('a', 'one'), chunk('b', 'two'), chunk('c', 'three')], embedder: pretendAi().embedder });
    const ai = pretendAi();
    const result = await syncHelp({ chunks: [chunk('a', 'one'), chunk('b', 'two, rewritten')], embedder: ai.embedder });
    expect(result).toEqual({ changed: 1, removed: 1, total: 2 });
    expect(ai.asked).toEqual(['Title b. two, rewritten']);
    const rows = await db().select().from(helpChunks);
    expect(rows.map((r) => r.id).sort()).toEqual(['a#1', 'b#1']);
    expect(rows.find((r) => r.id === 'b#1').body).toBe('two, rewritten');
  });

  test('if the AI fails, the table is left as it was and the check is still owed', async () => {
    const failing = async () => { throw new Error('AI is down'); };
    await expect(syncHelp({ chunks: [chunk('a', 'one')], embedder: failing })).rejects.toThrow('AI is down');
    expect(await helpIndexStatus()).toEqual({ chunks: 0, checkedAt: null });
    expect(await checkIsDue()).toBe(true);
  });

  test('an empty list is refused rather than wiping the table', async () => {
    await syncHelp({ chunks: [chunk('a', 'one')], embedder: pretendAi().embedder });
    await expect(syncHelp({ chunks: [], embedder: pretendAi().embedder })).rejects.toThrow('empty');
    expect((await helpIndexStatus()).chunks).toBe(1);
  });

  test("the real list of Help chunks saves, every one with its own name", async () => {
    const chunks = readChunks();
    expect(await syncHelp({ chunks, embedder: pretendAi().embedder })).toEqual({ changed: chunks.length, removed: 0, total: chunks.length });
    expect((await helpIndexStatus()).chunks).toBe(chunks.length);
  });
});

describe('once a day, at midnight UTC', () => {
  test('a check done today is not owed again until after the next midnight', async () => {
    await syncHelp({ chunks: [chunk('a', 'one')], embedder: pretendAi().embedder });
    expect(await checkIsDue()).toBe(false);
    expect(await checkIsDue(new Date(Date.now() + 24 * 60 * 60 * 1000))).toBe(true);
  });

  test('new Help text is noticed at once, even though today\'s check was done', async () => {
    await syncHelp({ chunks: [chunk('a', 'one')], embedder: pretendAi().embedder });
    expect(await checkIsDue()).toBe(false);
    expect(await helpHasChanged([chunk('a', 'one')])).toBe(false);
    expect(await helpHasChanged([chunk('a', 'one, now changed')])).toBe(true);
    expect(await helpHasChanged([chunk('a', 'one'), chunk('b', 'two')])).toBe(true);
    expect(await helpHasChanged([])).toBe(true);
  });

  test('the wait is counted to midnight UTC', () => {
    expect(msUntilMidnightUtc(new Date('2026-12-06T23:00:00Z'))).toBe(60 * 60 * 1000);
    expect(msUntilMidnightUtc(new Date('2026-12-07T00:00:00Z'))).toBe(24 * 60 * 60 * 1000);
  });
});

describe('asking the AI', () => {
  const realFetch = globalThis.fetch;
  const before = { id: process.env.CF_AI_ACCOUNT_ID, token: process.env.CF_AI_TOKEN };
  beforeEach(() => { process.env.CF_AI_ACCOUNT_ID = 'test-account'; process.env.CF_AI_TOKEN = 'test-token'; });
  afterAll(() => {
    globalThis.fetch = realFetch;
    for (const [name, value] of [['CF_AI_ACCOUNT_ID', before.id], ['CF_AI_TOKEN', before.token]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });

  test('a long list goes in batches and comes back in order', async () => {
    const sizes = [];
    globalThis.fetch = async (url, options) => {
      const { text } = JSON.parse(options.body);
      sizes.push(text.length);
      return { ok: true, status: 200, json: async () => ({ result: { data: text.map((t) => Array(DIMENSIONS).fill(Number(t))) } }) };
    };
    const numbers = await embed(Array.from({ length: 120 }, (_, i) => String(i)));
    expect(sizes).toEqual([50, 50, 20]);
    expect(numbers.map((n) => n[0])).toEqual(Array.from({ length: 120 }, (_, i) => i));
  });

  test('a bad answer is an error that does not mention the key', async () => {
    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ errors: [{ message: 'bad' }] }) });
    await expect(embed(['x'])).rejects.toThrow('status 401');
    await expect(embed(['x'])).rejects.not.toThrow('test-token');
  });
});
