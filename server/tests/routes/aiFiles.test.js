/* =====================================================================
   TESTS: AI SCANNER FILE ROUTES
   The AI files are only handed to accounts with the aiscan right (and
   admins). These tests put tiny fake files in a make-believe file storage
   (tests/helpers/r2.js; never the real model), then check who may download
   them and that only the five known names exist.
   ===================================================================== */

import request from 'supertest';
import { jest } from '@jest/globals';
import app from '../../app.js';
import { userById } from '../helpers/rows.js';
import { AI_ALLOWED } from '../../utils/aiFileNames.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { fakeR2 } from '../helpers/r2.js';
import { makeUser, bearer } from '../helpers/users.js';

let r2;
beforeAll(connectTestDb);
beforeEach(() => { r2 = fakeR2(); });
afterEach(async () => { jest.restoreAllMocks(); await clearTestDb(); });
afterAll(disconnectTestDb);

// Tiny made-up contents for each name (some with bytes that are not text)
const FAKE = {
  'ai.json': Buffer.from(JSON.stringify({ version: 1, builtAt: 'test', files: {} })),
  'model.onnx': Buffer.from([0, 1, 2, 3, 250, 251, 252, 253]),
  'art-vectors.bin': Buffer.from([9, 8, 7, 6, 5]),
  'art-ids.txt': Buffer.from('abc\ndef\n'),
  'projection.bin': Buffer.from([42]),
};

// Put one file's bytes into the make-believe file storage (the AI bucket, as the server names it in the tests)
async function store(name, bytes) {
  r2.put(`test-ai/${name}`, bytes);
}

// Put all five fake files in
async function storeFakes() {
  for (const name of AI_ALLOWED) await store(name, FAKE[name]);
}

// Ask for a file with the given account's login (or none), getting the raw bytes back
const download = (url, user) => {
  const req = request(app).get(url).buffer(true).parse((res, done) => {
    const parts = [];
    res.on('data', (part) => parts.push(part));
    res.on('end', () => done(null, Buffer.concat(parts)));
  });
  return user ? req.set('Authorization', bearer(user)) : req;
};

describe('who may download', () => {
  test('no login is 401 for every file', async () => {
    await storeFakes();
    for (const name of AI_ALLOWED) expect((await download(`/ai/${name}`)).status).toBe(401);
  });

  test('an ordinary account and a prism account are 403', async () => {
    await storeFakes();
    for (const roles of [[], ['prism']]) {
      const res = await download('/ai/model.onnx', await makeUser({ roles }));
      expect(res.status).toBe(403);
      expect(res.body.toString()).toContain('AI scanner access required');
    }
  });

  test('an aiscan account gets every file with the right bytes and length, privately', async () => {
    await storeFakes();
    const person = await makeUser({ roles: ['aiscan'] });
    for (const name of AI_ALLOWED) {
      const res = await download(`/ai/${name}`, person);
      expect(res.status).toBe(200);
      expect(Buffer.compare(res.body, FAKE[name])).toBe(0);
      expect(res.headers['content-length']).toBe(String(FAKE[name].length));
      expect(res.headers['cache-control']).toBe('private, no-store');
    }
  });

  test('an admin gets a file too', async () => {
    await storeFakes();
    const res = await download('/ai/projection.bin', await makeUser({ roles: ['admin'] }));
    expect(res.status).toBe(200);
    expect(Buffer.compare(res.body, FAKE['projection.bin'])).toBe(0);
  });
});

describe('only the known names exist', () => {
  test('any other name is 404, even with access', async () => {
    await storeFakes();
    const person = await makeUser({ roles: ['aiscan'] });
    for (const name of ['secret.txt', 'model.onnx.bak', '..%2Fpackage.json', '%2e%2e%2fapp.js', 'MODEL.ONNX', 'ai.json%00']) {
      expect((await download(`/ai/${name}`, person)).status).toBe(404);
    }
    expect((await download('/ai/model.onnx/extra', person)).status).toBe(404);
    expect((await download('/ai', person)).status).toBe(404);
  });

  test('a known name that was never uploaded is 404', async () => {
    const res = await download('/ai/ai.json', await makeUser({ roles: ['aiscan'] }));
    expect(res.status).toBe(404);
  });

  test('a file put in again under the same name replaces the old one (the newest is sent)', async () => {
    await storeFakes();
    await store('projection.bin', Buffer.from([1, 1]));
    const res = await download('/ai/projection.bin', await makeUser({ roles: ['aiscan'] }));
    expect([...res.body]).toEqual([1, 1]);
  });

  test('the request to file storage is signed, and asks only for the one file of the AI bucket', async () => {
    await storeFakes();
    await download('/ai/model.onnx', await makeUser({ roles: ['aiscan'] }));
    expect(r2.requests).toHaveLength(1);
    expect(r2.requests[0]).toMatchObject({ method: 'GET', path: 'test-ai/model.onnx' });
    expect(r2.requests[0].authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=test-key-id/);
  });

  test('without file storage set up it says so (503), and when storage is down it fails without leaking anything', async () => {
    await storeFakes();
    const person = await makeUser({ roles: ['aiscan'] });
    const saved = process.env.R2_SECRET_ACCESS_KEY;
    process.env.R2_SECRET_ACCESS_KEY = '';
    try {
      expect((await download('/ai/model.onnx', person)).status).toBe(503);
    } finally {
      process.env.R2_SECRET_ACCESS_KEY = saved;
    }
    jest.restoreAllMocks();
    r2 = fakeR2({ failWith: 500 });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const down = await download('/ai/model.onnx', person);
    expect(down.status).toBe(500);
    expect(down.body.toString()).not.toContain('test-secret');
  });
});

describe('giving and taking the right', () => {
  test('an admin can give aiscan and take it away, and the new right works on the files', async () => {
    await storeFakes();
    const admin = await makeUser({ roles: ['admin'] });
    const other = await makeUser();
    for (const roles of [['aiscan'], []]) {
      const res = await request(app).patch(`/admin/users/${other._id}`).set('Authorization', bearer(admin)).send({ roles });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ id: String(other._id), roles });
      const saved = await userById(other._id);
      expect([...saved.roles]).toEqual(roles);
      // The token carries the rights, so a fresh token for the changed account shows the effect
      expect((await download('/ai/model.onnx', saved)).status).toBe(roles.length ? 200 : 403);
    }
  });

  test('an aiscan account can not change rights', async () => {
    const target = await makeUser();
    const res = await request(app).patch(`/admin/users/${target._id}`).set('Authorization', bearer(await makeUser({ roles: ['aiscan'] }))).send({ roles: ['admin'] });
    expect(res.status).toBe(403);
  });
});
