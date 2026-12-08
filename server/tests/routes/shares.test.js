/* =====================================================================
   TESTS: SHARE LINKS
   The important promises: a visitor needs no account and can only look;
   nothing private comes out; only the owner can share or stop sharing; and
   a stopped (or deleted) share stops working.
   ===================================================================== */

import request from 'supertest';
import app from '../../app.js';
import { shares } from '../../db/schema.js';
import { countRows } from '../helpers/rows.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer, aCard } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

// A signed-in person with a chosen username, and shortcuts for their requests
async function setup(overrides = { username: 'trader_one' }) {
  const user = await makeUser(overrides);
  const auth = bearer(user);
  return {
    user,
    get: (url) => request(app).get(url).set('Authorization', auth),
    post: (url, body) => request(app).post(url).set('Authorization', auth).send(body),
    put: (url, body) => request(app).put(url).set('Authorization', auth).send(body),
    del: (url) => request(app).delete(url).set('Authorization', auth),
  };
}

// A binder with one card in it, whose notes include what it cost
async function binderWithACard(me) {
  const binder = (await me.post('/binders', { name: 'Trade binder' })).body;
  const card = aCard(1, 1, { count: 3, foil: true, added: '2026-01-01T00:00:00.000Z', extra: { Condition: 'LP', 'Purchase price': '99.00', 'Added prices': 'secret' } });
  expect((await me.put(`/binders/${binder._id}/cards`, { cards: [card] })).status).toBe(200);
  return binder;
}

test('a visitor with the link sees the cards and username, and nothing private', async () => {
  const me = await setup();
  const binder = await binderWithACard(me);
  const share = await me.post('/shares', { kind: 'binder', itemId: binder._id });
  expect(share.status).toBe(201);
  expect(share.body.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
  // No sign-in at all
  const seen = await request(app).get(`/shared/${share.body.token}`);
  expect(seen.status).toBe(200);
  expect(seen.headers['cache-control']).toBe('no-store');
  expect(seen.body).toMatchObject({ kind: 'binder', name: 'Trade binder', username: 'trader_one' });
  expect(seen.body.cards).toHaveLength(1);
  expect(seen.body.cards[0]).toMatchObject({ count: 3, foil: true, extra: { Condition: 'LP' } });
  // Nothing about the owner but the username, and nothing about what was paid or when
  const everything = JSON.stringify(seen.body);
  for (const secret of [me.user.email, me.user.name, me.user.id, '99.00', 'secret', '2026-01-01']) expect(everything).not.toContain(secret);
});

test('the link is live, stays the same when shared again, and stops working when sharing stops', async () => {
  const me = await setup();
  const list = (await me.post('/lists', { name: 'Haves' })).body;
  const first = (await me.post('/shares', { kind: 'list', itemId: list._id })).body;
  expect((await me.post('/shares', { kind: 'list', itemId: list._id })).body.token).toBe(first.token);
  expect((await me.get('/shares')).body).toEqual([{ kind: 'list', itemId: list._id, token: first.token, since: first.since }]);
  // The date it was first shared is sent too, and sharing it again doesn't move it
  expect(Date.parse(first.since)).toBeGreaterThan(0);
  // A change made after sharing shows through the same link
  await me.put(`/lists/${list._id}`, { name: 'For trade' });
  expect((await request(app).get(`/shared/${first.token}`)).body.name).toBe('For trade');
  expect((await me.del(`/shares/list/${list._id}`)).status).toBe(204);
  expect((await request(app).get(`/shared/${first.token}`)).status).toBe(404);
  // Sharing again makes a NEW link: the old one stays dead
  expect((await me.post('/shares', { kind: 'list', itemId: list._id })).body.token).not.toBe(first.token);
});

test('a shared deck never sends its Maybe board', async () => {
  const me = await setup();
  const deck = (await me.post('/decks', { name: 'Elves', format: 'modern' })).body;
  const saved = await me.put(`/decks/${deck._id}/cards`, { cards: [aCard(1, 1, { name: 'In The Deck' }), aCard(1, 2, { name: 'Only Thinking', zone: 'maybe' })] });
  expect(saved.status).toBe(200);
  const share = (await me.post('/shares', { kind: 'deck', itemId: deck._id })).body;
  const seen = await request(app).get(`/shared/${share.token}`);
  expect(seen.body.cards.map((card) => card.name)).toEqual(['In The Deck']);
  expect(JSON.stringify(seen.body)).not.toContain('Only Thinking');
});

test('deleting a deck ends its share', async () => {
  const me = await setup();
  const deck = (await me.post('/decks', { name: 'Elves', format: 'commander' })).body;
  const share = (await me.post('/shares', { kind: 'deck', itemId: deck._id })).body;
  expect((await request(app).get(`/shared/${share.token}`)).body).toMatchObject({ kind: 'deck', format: 'commander' });
  await me.del(`/decks/${deck._id}`);
  expect((await request(app).get(`/shared/${share.token}`)).status).toBe(404);
  expect(await countRows(shares)).toBe(0);
});

test('nobody can share or un-share another person\'s things, and a signed-out visitor can\'t make links', async () => {
  const me = await setup();
  const other = await setup({ username: 'someone_else' });
  const binder = await binderWithACard(me);
  expect((await other.post('/shares', { kind: 'binder', itemId: binder._id })).status).toBe(404);
  const share = (await me.post('/shares', { kind: 'binder', itemId: binder._id })).body;
  await other.del(`/shares/binder/${binder._id}`);
  expect((await request(app).get(`/shared/${share.token}`)).status).toBe(200);
  expect((await other.get('/shares')).body).toEqual([]);
  expect((await request(app).post('/shares').send({ kind: 'binder', itemId: binder._id })).status).toBe(401);
  expect((await request(app).get('/shared/not-a-real-link')).status).toBe(404);
  expect((await me.post('/shares', { kind: 'photo', itemId: binder._id })).status).toBe(400);
});

test('an account whose username is its email must pick one before sharing, and only once', async () => {
  const me = await setup({});
  const binder = (await me.post('/binders', { name: 'Trade binder' })).body;
  expect((await me.post('/shares', { kind: 'binder', itemId: binder._id })).status).toBe(409);
  expect((await me.put('/auth/username', { username: 'no spaces' })).status).toBe(400);
  expect((await me.put('/auth/username', { username: 'admin' })).status).toBe(400);
  await setup({ username: 'taken_name' });
  expect((await me.put('/auth/username', { username: 'Taken_Name' })).status).toBe(409);
  expect((await me.put('/auth/username', { username: 'Planes_Walker' })).body).toEqual({ username: 'planes_walker' });
  expect((await me.put('/auth/username', { username: 'second_name' })).status).toBe(400);
  expect((await me.post('/shares', { kind: 'binder', itemId: binder._id })).status).toBe(201);
});
