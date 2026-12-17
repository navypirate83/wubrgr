/* =====================================================================
   TESTS: THE SERVICE CHECKS (utils/serviceChecks.js and GET /admin/services)
   The real outside services are never called here: each check is
   replaced by a pretend one that answers fast, slowly, or fails.
   ===================================================================== */

import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';
import { serviceReport, resetServiceChecks, comboListDetail, NotSetUp, Busy } from '../../utils/serviceChecks.js';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(() => resetServiceChecks());
afterEach(clearTestDb);

// Pretend checks that all work
const good = () => ({
  database: async () => {},
  scryfallSearch: async () => 'https://example.test/small.jpg',
  scryfallPictures: async () => {},
  fileStorage: async () => {},
  spellbook: async () => null,
  comboList: async () => '4060 combos, made 2026-12-17',
});

describe('serviceReport', () => {
  test('everything answering gives overall ok, with a row per service', async () => {
    const r = await serviceReport({ asks: good() });
    expect(r.overall).toBe('ok');
    expect(r.services.map((s) => s.id)).toEqual(['database', 'scryfallSearch', 'scryfallPictures', 'fileStorage', 'spellbook', 'comboList']);
    expect(r.services.every((s) => s.status === 'ok')).toBe(true);
  });

  test('a failing picture host shows down with a short reason, and the others stay ok', async () => {
    const asks = { ...good(), scryfallPictures: async () => { throw new Error('answered 503'); } };
    const r = await serviceReport({ asks });
    const pictures = r.services.find((s) => s.id === 'scryfallPictures');
    expect(pictures).toMatchObject({ status: 'down', detail: 'answered 503' });
    expect(r.services.find((s) => s.id === 'scryfallSearch').status).toBe('ok');
    expect(r.overall).toBe('down');
  });

  test('the picture check gets the address the search check found', async () => {
    let got = null;
    const asks = { ...good(), scryfallPictures: async (address) => { got = address; } };
    await serviceReport({ asks });
    expect(got).toBe('https://example.test/small.jpg');
  });

  test('a slow answer is amber, not red', async () => {
    let t = 0;
    const now = () => t;
    const asks = { ...good(), database: async () => { t += 5000; } };
    const r = await serviceReport({ asks, now });
    expect(r.services[0].status).toBe('slow');
    expect(r.overall).toBe('slow');
  });

  test('the answer is reused for a minute, then asked again', async () => {
    let t = 0;
    const now = () => t;
    let calls = 0;
    const asks = { ...good(), database: async () => { calls += 1; } };
    await serviceReport({ asks, now });
    t += 30000;
    await serviceReport({ asks, now });
    expect(calls).toBe(1);
    t += 40000;
    await serviceReport({ asks, now });
    expect(calls).toBe(2);
  });
});

describe('a service that is not switched on', () => {
  test('shows off (grey) and does not turn the overall answer red', async () => {
    const asks = { ...good(), fileStorage: async () => { throw new NotSetUp(); } };
    const r = await serviceReport({ asks });
    expect(r.services.find((s) => s.id === 'fileStorage').status).toBe('off');
    expect(r.overall).toBe('ok');
  });
});

describe('Commander Spellbook (an optional service)', () => {
  test('a 429 shows busy (amber) with its reason, and does not turn the overall answer red', async () => {
    const asks = { ...good(), spellbook: async () => { throw new Busy('refused us with a 429; paused 5 min.'); } };
    const r = await serviceReport({ asks });
    expect(r.services.find((s) => s.id === 'spellbook')).toMatchObject({ status: 'busy', detail: 'refused us with a 429; paused 5 min.' });
    expect(r.overall).toBe('ok');
  });

  test('even when it is down it never turns the overall answer red (so the hourly watcher stays green)', async () => {
    const asks = { ...good(), spellbook: async () => { throw new Error('no answer.'); } };
    const r = await serviceReport({ asks });
    expect(r.services.find((s) => s.id === 'spellbook').status).toBe('down');
    expect(r.overall).toBe('ok');
  });

  test('a required service being down still does', async () => {
    const asks = { ...good(), database: async () => { throw new Error('timed out'); }, spellbook: async () => null };
    expect((await serviceReport({ asks })).overall).toBe('down');
  });
});

describe('GET /admin/services', () => {
  test('only an admin may ask', async () => {
    const user = await makeUser();
    expect((await request(app).get('/admin/services').set('Authorization', bearer(user))).status).toBe(403);
    expect((await request(app).get('/admin/services')).status).toBe(401);
  });
});

describe('GET /api/health/deep', () => {
  const OLD = process.env.HEALTH_TOKEN;
  afterEach(() => { if (OLD === undefined) delete process.env.HEALTH_TOKEN; else process.env.HEALTH_TOKEN = OLD; });

  test('does not exist while no HEALTH_TOKEN is set', async () => {
    delete process.env.HEALTH_TOKEN;
    expect((await request(app).get('/api/health/deep')).status).toBe(404);
  });

  test('refuses a missing or wrong token', async () => {
    process.env.HEALTH_TOKEN = 'a-long-test-token-1234';
    expect((await request(app).get('/api/health/deep')).status).toBe(401);
    expect((await request(app).get('/api/health/deep').set('X-Health-Token', 'wrong-wrong-wrong-12')).status).toBe(401);
  });
});

// The daily combo list's row: what is loaded, and whether it is missing or old (it never counts in "overall")
test('the combo list row says how many and when, and is a problem when missing or old, without turning overall red', async () => {
  const now = Date.parse('2026-12-18T00:00:00Z');
  expect(comboListDetail({ count: 4060, madeAt: '2026-12-17T06:03:00.000Z' }, now)).toBe('4060 combos, made 2026-12-17');
  expect(() => comboListDetail(null, now)).toThrow('not loaded yet');
  expect(() => comboListDetail({ count: 4060, madeAt: '2026-12-10T06:00:00.000Z' }, now)).toThrow('more than 3 days old');
  expect(() => comboListDetail({ count: 1, madeAt: 'nonsense' }, now)).toThrow();
  const r = await serviceReport({ asks: { ...good(), comboList: async () => { throw new Error('not loaded yet'); } } });
  expect(r.services.find((s) => s.id === 'comboList')).toMatchObject({ status: 'down', label: 'Daily combo list' });
  expect(r.overall).toBe('ok');
});
