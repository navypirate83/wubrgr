/* =====================================================================
   TESTS: HOW FULL THE ACCOUNT IS (GET /usage)
   Needs a sign-in, measures only the signed-in person's own cards and
   gives the limits the saves are held to.
   ===================================================================== */

import request from 'supertest';
import app from '../../app.js';
import Binder from '../../models/Binder.js';
import Card from '../../models/Card.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

test('needs a sign-in', async () => {
  expect((await request(app).get('/usage')).status).toBe(401);
});

test('an empty account uses nothing, and the limits are the account limits', async () => {
  const user = await makeUser();
  const res = await request(app).get('/usage').set('Authorization', bearer(user));
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ bytes: 0, cards: 0, binders: 0, lists: 0, decks: 0 });
  expect(res.body.bytesLimit).toBe(25 * 1024 * 1024);
  expect(res.body.cardsLimit).toBe(100000);
  expect(res.body.bindersLimit).toBe(200);
});

test('it counts only the binders and cards of the signed-in person', async () => {
  const mine = await makeUser();
  const other = await makeUser();
  const binder = await Binder.create({ name: 'Mine', owner: mine._id });
  const theirs = await Binder.create({ name: 'Theirs', owner: other._id });
  const card = (b, owner) => ({ binder: b._id, owner, page: 1, pocket: 1, name: 'Sol Ring', set: 'cmm', number: '400', face: 0, image: 'https://cards.scryfall.io/normal/front/a/b/ab.jpg' });
  await Card.create(card(binder, mine._id));
  await Card.create({ ...card(theirs, other._id), pocket: 2 });
  const res = await request(app).get('/usage').set('Authorization', bearer(mine));
  expect(res.body.cards).toBe(1);
  expect(res.body.binders).toBe(1);
  expect(res.body.bytes).toBeGreaterThan(0);
});
