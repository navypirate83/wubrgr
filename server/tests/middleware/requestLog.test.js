/* =====================================================================
   TESTS: THE REQUEST LOG
   A tiny pretend server with a few routes, so we can see exactly what
   gets written for each kind of request (middleware/requestLog.js).
   ===================================================================== */

import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';
import { requestLog } from '../../middleware/requestLog.js';
import { errorHandler } from '../../middleware/errorHandler.js';

// A pretend server: one fine route, one that breaks, and the real error handler at the end
function pretendApp() {
  const app = express();
  app.use(requestLog);
  const router = express.Router();
  router.get('/', (req, res) => res.json({ ok: true }));
  router.get('/:id/cards', (req, res) => res.json({ ok: true }));
  app.use('/binders', router);
  app.get('/boom', () => { throw new Error('database said no'); });
  app.use(errorHandler);
  return app;
}

// Catch what the log writes, as parsed lines
function catchLog() {
  const lines = [];
  const grab = (stream) => jest.spyOn(stream, 'write').mockImplementation((text) => { lines.push(JSON.parse(String(text))); return true; });
  grab(process.stdout);
  grab(process.stderr);
  return lines;
}

afterEach(() => {
  jest.restoreAllMocks();
  process.env.LOG_LEVEL = 'silent';
});

test('a finished request writes one line with its route pattern, status and time, never the real address', async () => {
  process.env.LOG_LEVEL = 'info';
  const lines = catchLog();
  await request(pretendApp()).get('/binders/6571ab3f9c2e/cards?token=SECRETVALUE');
  expect(lines).toHaveLength(1);
  expect(lines[0].event).toBe('request_done');
  expect(lines[0].details).toMatchObject({ route: 'GET /binders/:id/cards', method: 'GET', status: 200 });
  expect(Number.isInteger(lines[0].details.ms)).toBe(true);
  expect(JSON.stringify(lines)).not.toMatch(/6571ab3f9c2e|SECRETVALUE/);
});

test("a router's own \"/\" is written without the trailing slash", async () => {
  process.env.LOG_LEVEL = 'info';
  const lines = catchLog();
  await request(pretendApp()).get('/binders');
  expect(lines[0].details.route).toBe('GET /binders');
});

test('"request_start" shows only at debug level', async () => {
  process.env.LOG_LEVEL = 'debug';
  const lines = catchLog();
  await request(pretendApp()).get('/binders/abc/cards');
  expect(lines.map((l) => l.event)).toEqual(['request_start', 'request_done']);
});

test('an unknown address is logged as "(no route)" and the address is not repeated', async () => {
  process.env.LOG_LEVEL = 'info';
  const lines = catchLog();
  const res = await request(pretendApp()).get('/wp-admin/setup.php');
  expect(res.status).toBe(404);
  expect(lines[0].details).toMatchObject({ route: 'GET (no route)', status: 404 });
  expect(JSON.stringify(lines)).not.toContain('wp-admin');
});

test('a request that breaks writes "request_failed" with its route and message, then "request_done" with 500', async () => {
  process.env.LOG_LEVEL = 'info';
  const lines = catchLog();
  const res = await request(pretendApp()).get('/boom');
  expect(res.status).toBe(500);
  expect(lines.map((l) => l.event)).toEqual(['request_failed', 'request_done']);
  expect(lines[0].details).toEqual({ route: 'GET /boom', message: 'database said no' });
  expect(lines[1].details.status).toBe(500);
});
