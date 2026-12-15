/* =====================================================================
   TESTS: THE HEALTH NUMBERS (utils/requestStats.js and GET /admin/health)
   Requests are counted, saved by the hour, and added up for the admin
   Health page. Only admins may read it, and nothing about WHO asked is
   ever kept. Every name and email below is made up.
   ===================================================================== */

import request from 'supertest';
import { EventEmitter } from 'node:events';
import { requestLog } from '../../middleware/requestLog.js';
import app from '../../app.js';
import { sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { recentErrors, requestStats } from '../../db/schema.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';
import { bucketOf, flush, p95Of, record, recordError, report, resetStats } from '../../utils/requestStats.js';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(() => resetStats());
afterEach(clearTestDb);

describe('the speed buckets', () => {
  test('a time goes in the right bucket, and the slowest bucket has no top edge', () => {
    expect([0, 24, 25, 99, 100, 1599, 1600, 99999].map(bucketOf)).toEqual([0, 0, 1, 2, 3, 6, 7, 7]);
  });

  test('p95 is the top edge of the bucket holding the 95th request in 100', () => {
    // 94 fast (under 25) and 6 in the 100-200 bucket: the 95th request is in the 100-200 bucket
    expect(p95Of([94, 0, 0, 6, 0, 0, 0, 0])).toEqual({ ms: 200, open: false });
    // 96 fast, 4 slow: the 95th is still a fast one
    expect(p95Of([96, 0, 0, 0, 0, 0, 0, 4])).toEqual({ ms: 25, open: false });
    // No requests at all
    expect(p95Of([0, 0, 0, 0, 0, 0, 0, 0])).toEqual({ ms: null, open: false });
    // Mostly slower than the last edge: open ended
    expect(p95Of([0, 0, 0, 0, 0, 0, 0, 10])).toEqual({ ms: 1600, open: true });
  });
});

describe('counting and saving', () => {
  test('requests are counted per route and hour, failures are counted, and the alive-check, the Health page itself and browser preflights are left out', async () => {
    const now = new Date('2026-12-05T10:30:00Z');
    record({ route: 'GET /binders', status: 200, ms: 10 }, now);
    record({ route: 'GET /binders', status: 200, ms: 120 }, now);
    record({ route: 'GET /binders', status: 500, ms: 30 }, now);
    record({ route: 'GET /api/health', status: 200, ms: 1 }, now);
    record({ route: 'GET /admin/health', status: 200, ms: 1 }, now);
    record({ route: 'OPTIONS (no route)', status: 204, ms: 1 }, now);
    await flush();
    const rows = await db().select().from(requestStats);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ route: 'GET /binders', requests: 3, errors: 1, totalMs: 160, speedUnder25: 1, speedUnder50: 1, speedUnder200: 1 });
    expect(rows[0].hour.toISOString()).toBe('2026-12-05T10:00:00.000Z');
  });

  test('saving again in the same hour ADDS to the row, it does not replace it', async () => {
    const now = new Date('2026-12-05T10:30:00Z');
    record({ route: 'POST /binders', status: 201, ms: 10 }, now);
    await flush();
    record({ route: 'POST /binders', status: 201, ms: 10 }, now);
    record({ route: 'POST /binders', status: 500, ms: 10 }, now);
    await flush();
    const rows = await db().select().from(requestStats);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ requests: 3, errors: 1, totalMs: 30, speedUnder25: 3 });
  });

  test('with nothing waiting, saving writes nothing (so the database can sleep)', async () => {
    await flush();
    expect(await db().select().from(requestStats)).toHaveLength(0);
    expect(await db().select().from(recentErrors)).toHaveLength(0);
  });

  test('a failed-request note is cleaned before it is kept: no email, no values after "params:"', async () => {
    recordError({ route: 'POST /binders', message: 'Failed query: insert ...\nparams: Jane Q Public,jane@example.com' });
    await flush();
    const [note] = await db().select().from(recentErrors);
    expect(note.route).toBe('POST /binders');
    expect(note.message).toContain('Failed query: insert');
    expect(JSON.stringify(note)).not.toMatch(/Jane|jane@/);
  });

  test('numbers older than 30 days, and notes beyond the newest 200, are tidied away', async () => {
    const old = new Date(Date.now() - 31 * 24 * 3600000);
    await db().insert(requestStats).values({ hour: old, route: 'GET /old', requests: 1 });
    await db().execute(sql`insert into recent_errors (at, route, message) select now() - (g || ' minutes')::interval, 'GET /x', 'm' from generate_series(1, 210) g`);
    record({ route: 'GET /new', status: 200, ms: 5 });
    await flush();
    const routes = (await db().select().from(requestStats)).map((r) => r.route);
    expect(routes).toEqual(['GET /new']);
    expect(await db().select().from(recentErrors)).toHaveLength(200);
  });
});

describe('failures that never reach the error handler', () => {
  // Run the request log on a pretend request and answer, the way Express would
  const answer = async (statusCode, errorNoted = false) => {
    const res = Object.assign(new EventEmitter(), { statusCode, locals: { errorNoted } });
    requestLog({ method: 'GET', baseUrl: '/scryfall', route: { path: '/search' } }, res, () => {});
    res.emit('finish');
    await flush();
  };

  test('a 502 sent by hand gets a note, and a 200 does not', async () => {
    await answer(200);
    await answer(502);
    const notes = await db().select().from(recentErrors);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ route: 'GET /scryfall/search', message: 'Answered with status 502' });
  });

  test('one the error handler already noted is not noted twice', async () => {
    await answer(500, true);
    expect(await db().select().from(recentErrors)).toHaveLength(0);
  });
});

describe('the report', () => {
  test('adds up the range: requests, per minute, errors and their share, speed, slowest routes, recent errors', async () => {
    const now = new Date('2026-12-05T10:30:00Z');
    // 100 requests to one route: 90 quick, 10 in the 400-800 ms bucket; 2 of them failed
    for (let i = 0; i < 90; i += 1) record({ route: 'GET /fast', status: 200, ms: 5 }, now);
    for (let i = 0; i < 8; i += 1) record({ route: 'GET /slow', status: 200, ms: 500 }, now);
    for (let i = 0; i < 2; i += 1) record({ route: 'GET /slow', status: 500, ms: 500 }, now);
    // A route with only 2 requests is too few to be called "slow"
    for (let i = 0; i < 2; i += 1) record({ route: 'GET /rare', status: 200, ms: 5000 }, now);
    recordError({ route: 'GET /slow', message: 'it broke' }, now);
    await flush();
    const result = await report('24h', now);
    expect(result).toMatchObject({ range: '24h', requests: 102, errors: 2, errorPercent: 2 });
    // 24 hours back from 10:30 starts at 10:00 the day before: 24.5 hours = 1470 minutes
    expect(result.requestsPerMin).toBe(Math.round((102 / 1470) * 100) / 100);
    // 10 of 102 are slow, so the 95th is in the 400-800 bucket
    expect(result.p95Ms).toBe(800);
    expect(result.slowest.map((r) => r.route)).toEqual(['GET /slow', 'GET /fast']);
    expect(result.slowest[0]).toMatchObject({ requests: 10, avgMs: 500, p95Ms: 800, p95Open: false });
    expect(result.recentErrors).toHaveLength(1);
    expect(result.recentErrors[0]).toMatchObject({ route: 'GET /slow', message: 'it broke' });
  });

  test('an empty range gives zeros, not an error', async () => {
    const result = await report('1h');
    expect(result).toMatchObject({ requests: 0, errors: 0, errorPercent: 0, p95Ms: null, slowest: [], recentErrors: [] });
  });

  test('only rows inside the range are counted', async () => {
    const now = new Date('2026-12-05T10:30:00Z');
    record({ route: 'GET /a', status: 200, ms: 5 }, new Date('2026-12-05T10:10:00Z'));
    record({ route: 'GET /a', status: 200, ms: 5 }, new Date('2026-12-03T10:10:00Z'));
    await flush();
    expect((await report('1h', now)).requests).toBe(1);
    expect((await report('24h', now)).requests).toBe(1);
    expect((await report('7d', now)).requests).toBe(2);
  });
});

describe('GET /admin/health', () => {
  test('an admin gets the report, including requests that just happened, and nothing about who asked', async () => {
    const admin = await makeUser({ roles: ['admin'] });
    await request(app).get('/nothing-here');
    const res = await request(app).get('/admin/health?range=1h').set('Authorization', bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ range: '1h', requests: 1, errors: 0 });
    expect(Object.keys(res.body).sort()).toEqual(['errorPercent', 'errors', 'p95Ms', 'p95Open', 'range', 'recentErrors', 'requestsPerMin', 'requests', 'slowest'].sort());
    expect(JSON.stringify(res.body)).not.toContain(admin.email);
    // The Health page asking for itself is not counted
    const again = await request(app).get('/admin/health?range=1h').set('Authorization', bearer(admin));
    expect(again.body.requests).toBe(1);
  });

  test('the range is 24 hours when left out, and a made-up range is refused', async () => {
    const admin = await makeUser({ roles: ['admin'] });
    expect((await request(app).get('/admin/health').set('Authorization', bearer(admin))).body.range).toBe('24h');
    expect((await request(app).get('/admin/health?range=forever').set('Authorization', bearer(admin))).status).toBe(400);
    expect((await request(app).get('/admin/health?range=1h&range=24h').set('Authorization', bearer(admin))).status).toBe(400);
  });

  test('ordinary accounts, other rights and signed-out visitors are turned away', async () => {
    for (const roles of [[], ['prism'], ['aiscan'], ['trainer']]) {
      const user = await makeUser({ roles });
      expect((await request(app).get('/admin/health').set('Authorization', bearer(user))).status).toBe(403);
    }
    expect((await request(app).get('/admin/health')).status).toBe(401);
  });
});
