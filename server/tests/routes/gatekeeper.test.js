/* =====================================================================
   TESTS: THE GATEKEEPER'S RESULTS
   - The upload needs the key, and does not exist without the setting.
   - Only admins can read the results.
   - Sending a run again replaces it, and approval clears the waiting count.
   - A failed newest run still shows the last good one.
   ===================================================================== */

import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(async () => { delete process.env.GATEKEEPER_KEY; await clearTestDb(); });
afterAll(disconnectTestDb);

const KEY = 'k'.repeat(40);
const RUN = {
  name: '2026-01-01-0330', ranAt: '2026-01-01T11:30:00.000Z', ok: true, problems: [], approved: false, streak: 0,
  items: [
    { n: 1, verdict: 'right', reason: 'Same card', extra: 'not kept' },
    { n: 2, verdict: 'wrong', reason: 'Different card', fix: { status: 'confirmed', name: 'Opt', set: 'xln', number: '65', lang: 'en' } },
  ],
};
const send = (body, key = KEY) => request(app).post('/gatekeeper/report').set('x-gatekeeper-key', key).send(body);
const readAs = (user) => request(app).get('/admin/gatekeeper').set('Authorization', bearer(user));
const admin = () => makeUser({ roles: ['admin'] });

test('without the setting the upload route does not exist, and a wrong key is refused', async () => {
  expect((await send(RUN)).status).toBe(404);
  process.env.GATEKEEPER_KEY = KEY;
  expect((await send(RUN, 'x'.repeat(40))).status).toBe(401);
  expect((await send({ name: 'x' })).status).toBe(400);
});

test('only an admin can read, and unknown fields are dropped', async () => {
  process.env.GATEKEEPER_KEY = KEY;
  expect((await send(RUN)).status).toBe(200);
  expect((await readAs(await makeUser())).status).toBe(403);
  const got = (await readAs(await admin())).body;
  expect(got.waiting).toBe(2);
  expect(got.latest.items).toHaveLength(2);
  expect(got.latest.items[0]).toEqual({ n: 1, verdict: 'right', reason: 'Same card' });
});

test('sending a run again replaces it, and a failed run keeps the last good one in view', async () => {
  process.env.GATEKEEPER_KEY = KEY;
  await send(RUN);
  await send({ ...RUN, approved: true, streak: 1 });
  await send({ name: 'failed-1', ranAt: '2026-01-02T11:30:00.000Z', ok: false, problems: ['It stopped.'], items: [] });
  const got = (await readAs(await admin())).body;
  expect(got.waiting).toBe(0);
  expect(got.latest.ok).toBe(false);
  expect(got.lastGood.name).toBe(RUN.name);
});
