/* =====================================================================
   TESTS: THE POSTGRES CONNECTION AND ITS TEST SAFETY LOCK
   ===================================================================== */

import { sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { users, binders, binderCards, deckCards, decks } from '../../db/schema.js';
import { clearTestPg, connectTestPg, disconnectTestPg } from '../helpers/pg.js';

beforeAll(connectTestPg);
afterAll(disconnectTestPg);
beforeEach(clearTestPg);

describe('the Postgres connection', () => {
  test('connects to the test database, which is not the real one', async () => {
    const result = await db().execute(sql`select 1 as one`);
    expect(result.rows[0].one).toBe(1);
    expect(process.env.NODE_ENV).toBe('test');
  });

  test('a new row gets a 24-character id made by the database', async () => {
    const [user] = await db().insert(users).values({ email: 'a@x.com', username: 'alice', password: 'x' }).returning();
    expect(user.id).toMatch(/^[0-9a-f]{24}$/);
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  test('emptying the tables between tests really empties them', async () => {
    const rows = await db().select().from(users);
    expect(rows).toHaveLength(0);
  });

  test('the rules hold: copies 1 to 999, one card per pocket, https pictures', async () => {
    const [user] = await db().insert(users).values({ email: 'a@x.com', username: 'alice', password: 'x' }).returning();
    const [binder] = await db().insert(binders).values({ owner: user.id, name: 'Red' }).returning();
    const card = { owner: user.id, binder: binder.id, page: 1, pocket: 1, name: 'Bolt', image: 'https://x/y.jpg' };
    await db().insert(binderCards).values(card);
    await expect(db().insert(binderCards).values({ ...card, pocket: 2, count: 1000 })).rejects.toThrow();
    await expect(db().insert(binderCards).values(card)).rejects.toThrow();
    await expect(db().insert(binderCards).values({ ...card, pocket: 3, image: 'http://x/y.jpg' })).rejects.toThrow();
  });

  test('deleting a binder removes its cards but not a deck card with the same name; deleting the account removes everything', async () => {
    const [user] = await db().insert(users).values({ email: 'a@x.com', username: 'alice', password: 'x' }).returning();
    const [binder] = await db().insert(binders).values({ owner: user.id, name: 'Red' }).returning();
    const [deck] = await db().insert(decks).values({ owner: user.id, name: 'Burn' }).returning();
    await db().insert(binderCards).values({ owner: user.id, binder: binder.id, page: 1, pocket: 1, name: 'Bolt', image: 'https://x/y.jpg' });
    await db().insert(deckCards).values({ owner: user.id, deck: deck.id, position: 0, name: 'Bolt', image: 'https://x/y.jpg' });
    await db().delete(binders).where(sql`${binders.id} = ${binder.id}`);
    expect(await db().select().from(binderCards)).toHaveLength(0);
    expect(await db().select().from(deckCards)).toHaveLength(1);
    await db().delete(users).where(sql`${users.id} = ${user.id}`);
    expect(await db().select().from(deckCards)).toHaveLength(0);
    expect(await db().select().from(decks)).toHaveLength(0);
  });
});

describe('the test safety lock', () => {
  test('refuses to run when the test address is the real database', async () => {
    const saved = process.env.TEST_DATABASE_URL;
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
    try {
      await expect(clearTestPg()).rejects.toThrow(/same database as the real one/);
    } finally {
      process.env.TEST_DATABASE_URL = saved;
    }
  });

  test('refuses to run when there is no test address', async () => {
    const saved = process.env.TEST_DATABASE_URL;
    process.env.TEST_DATABASE_URL = '';
    try {
      await expect(clearTestPg()).rejects.toThrow(/missing/);
    } finally {
      process.env.TEST_DATABASE_URL = saved;
    }
  });
});
