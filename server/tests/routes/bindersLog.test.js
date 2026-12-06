/* =====================================================================
   TESTS: WHAT CREATING A BINDER WRITES TO THE LOG
   The worked example of logging inside a route (routes/binders.js):
   a "start" line, then an "ok" line (or a "refused" line when the
   account is full). The person appears only as an id, and nothing from
   the request body (the binder's name) ever reaches the log.
   ===================================================================== */

import request from 'supertest';
import { jest } from '@jest/globals';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
afterEach(async () => {
  jest.restoreAllMocks();
  process.env.LOG_LEVEL = 'silent';
  delete process.env.MAX_BINDERS;
  await clearTestDb();
});

// Turn the log on and catch every line it writes (parsed)
function catchLog() {
  process.env.LOG_LEVEL = 'info';
  const lines = [];
  const grab = (stream) => jest.spyOn(stream, 'write').mockImplementation((text) => { lines.push(JSON.parse(String(text))); return true; });
  grab(process.stdout);
  grab(process.stderr);
  return lines;
}

test('creating a binder writes a start line and an ok line, with the id only, never the name or the email', async () => {
  const user = await makeUser();
  const lines = catchLog();
  const res = await request(app).post('/binders').set('Authorization', bearer(user)).send({ name: 'My Secret Binder Name' });
  expect(res.status).toBe(201);
  const mine = lines.filter((l) => l.event.startsWith('binder_create'));
  expect(mine.map((l) => l.event)).toEqual(['binder_create_start', 'binder_create_ok']);
  expect(mine[0].details).toEqual({ userId: String(user._id) });
  expect(mine[1].details.userId).toBe(String(user._id));
  expect(Number.isInteger(mine[1].details.ms)).toBe(true);
  const everything = JSON.stringify(lines);
  expect(everything).not.toContain('My Secret Binder Name');
  expect(everything).not.toContain(user.email);
});

test('a full account gets a start line and a refused line, and no ok line', async () => {
  process.env.MAX_BINDERS = '1';
  const user = await makeUser();
  const auth = bearer(user);
  await request(app).post('/binders').set('Authorization', auth).send({ name: 'First' });
  const lines = catchLog();
  const res = await request(app).post('/binders').set('Authorization', auth).send({ name: 'Second' });
  expect(res.status).toBe(400);
  const mine = lines.filter((l) => l.event.startsWith('binder_create'));
  expect(mine.map((l) => l.event)).toEqual(['binder_create_start', 'binder_create_refused']);
  expect(mine[1].details).toEqual({ userId: String(user._id), reason: 'account_full' });
});

test('a binder that fails the checks writes no binder lines at all (nothing was started)', async () => {
  const user = await makeUser();
  const lines = catchLog();
  const res = await request(app).post('/binders').set('Authorization', bearer(user)).send({});
  expect(res.status).toBe(400);
  expect(lines.filter((l) => l.event.startsWith('binder_create'))).toEqual([]);
});
