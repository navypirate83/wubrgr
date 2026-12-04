/* =====================================================================
   TESTS: COPYING FROM MONGODB INTO POSTGRES
   Old-style documents (some missing fields that newer ones have, some
   broken on purpose) are put into the MongoDB TEST database, copied into
   the Postgres TEST database, and the report is checked: what went in,
   what was left out and why, and that the final check notices the
   difference.
   ===================================================================== */

import mongoose from 'mongoose';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { binderCards, binders, deckCards, decks, listCards, lists, prismSets, refreshTokens, userSettings, users } from '../../db/schema.js';
import { COLLECTIONS } from '../../models/collectionNames.js';
import { copyAll } from '../../utils/copyToPostgres.js';
import { clearTestMongo, connectTestMongo, connectTestDb, clearTestDb, disconnectTestDb, disconnectTestMongo } from '../helpers/db.js';
import { countRows } from '../helpers/rows.js';

beforeAll(async () => { await connectTestMongo(); await connectTestDb(); });
afterEach(async () => { await clearTestMongo(); await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); await disconnectTestMongo(); });

const ObjectId = mongoose.Types.ObjectId;
const mongo = () => mongoose.connection.db;
const put = (name, docs) => mongo().collection(COLLECTIONS[name]).insertMany(docs);
const IMAGE = 'https://cards.scryfall.io/normal/front/a/b/ab.jpg';
const HOUR = 60 * 60 * 1000;

// One whole old-style account, with its things, and returns the ids made
async function oldAccount({ email = 'old@example.com', name = 'Old Account' } = {}) {
  const ids = { user: new ObjectId(), binder: new ObjectId(), list: new ObjectId(), deck: new ObjectId() };
  await put('user', [{
    _id: ids.user, email, name, username: email, password: `$2a$10$${'a'.repeat(53)}`, roles: ['prism'],
    settings: { theme: 'dark', phoneAcross: 3 }, settingsSavedAt: new Date('2026-01-02'), createdAt: new Date('2025-05-05'), updatedAt: new Date('2025-06-06'),
  }]);
  await put('binder', [{ _id: ids.binder, owner: ids.user, name: 'Red', color: null, cover: 'red', pages: 10, pageLayout: '4x4' }]);
  await put('card', [
    { owner: ids.user, binder: ids.binder, page: 1, pocket: 1, name: 'Bolt', set: 'lea', number: '161', face: 0, image: IMAGE, count: 3, foil: true, extra: { Condition: 'NM' } },
    // An older card: no face, language, count or foil written at all
    { owner: ids.user, binder: ids.binder, page: 1, pocket: 2, name: 'Imp', image: IMAGE },
  ]);
  await put('list', [{ _id: ids.list, owner: ids.user, name: 'Wants' }]);
  await put('listCard', [{ owner: ids.user, list: ids.list, position: 0, name: 'Sol Ring', set: 'cmm', number: '400', image: IMAGE, count: 2, manaCost: '{1}', typeLine: 'Artifact' }]);
  await put('deck', [{ _id: ids.deck, owner: ids.user, name: 'Burn', format: 'modern' }]);
  await put('deckCard', [{ owner: ids.user, deck: ids.deck, position: 0, name: 'Bolt', image: IMAGE, count: 4, zone: 'side' }]);
  await put('prismSet', [{ owner: ids.user, clientId: 'c1', name: 'Set', corner: 1, decks: [{ deckId: String(ids.deck), slot: 1 }], pins: [], painted: { bolt: [['d1']] }, names: {}, editedAt: 5 }]);
  await put('refreshToken', [
    { user: ids.user, tokenHash: 'live', family: 'f', expiresAt: new Date(Date.now() + HOUR) },
    { user: ids.user, tokenHash: 'dead', family: 'f', expiresAt: new Date(Date.now() - HOUR) },
  ]);
  return ids;
}

test('a whole old-style account is copied, with older cards filled in, and the check finds nothing different', async () => {
  const ids = await oldAccount();
  const report = await copyAll({ mongo: mongo(), pg: db(), replace: true });
  expect(report.ok).toBe(true);
  expect(report.skipped).toEqual([]);
  expect(report.tables.users).toMatchObject({ read: 1, copied: 1 });
  expect(report.tables.binder_cards).toMatchObject({ read: 2, copied: 2 });
  // The expired login is left out on purpose, the live one is copied
  expect(report.tables.refresh_tokens).toMatchObject({ read: 2, copied: 1, expired: 1 });
  expect(report.verification.mismatches).toEqual([]);
  expect(report.verification.totals.mongo.binderCopies).toBe(4);
  expect(report.verification.totals.postgres.binderCopies).toBe(4);
  // Ids are kept, so every link still points at the right thing
  const [binder] = await db().select().from(binders);
  expect(binder.id).toBe(String(ids.binder));
  expect(binder.owner).toBe(String(ids.user));
  const [imp] = await db().select().from(binderCards).where(eq(binderCards.name, 'Imp'));
  expect(imp).toMatchObject({ face: 0, lang: 'en', count: 1, foil: false, set: '', number: '', extra: null });
  const [bolt] = await db().select().from(binderCards).where(eq(binderCards.name, 'Bolt'));
  expect(bolt).toMatchObject({ count: 3, foil: true, extra: { Condition: 'NM' } });
  // Settings, the other kinds of card, and PRISM
  expect((await db().select().from(userSettings))[0].settings).toEqual({ theme: 'dark', phoneAcross: 3 });
  expect((await db().select().from(listCards))[0]).toMatchObject({ list: String(ids.list), count: 2, manaCost: '{1}' });
  expect((await db().select().from(deckCards))[0]).toMatchObject({ deck: String(ids.deck), zone: 'side', slot: null });
  expect((await db().select().from(decks))[0].format).toBe('modern');
  expect((await db().select().from(prismSets))[0]).toMatchObject({ clientId: 'c1', corner: 1, editedAt: 5 });
  // The account itself keeps its scrambled password, dates and rights
  const [user] = await db().select().from(users);
  expect(user).toMatchObject({ roles: ['prism'], email: 'old@example.com' });
  expect(user.password.startsWith('$2a$10$')).toBe(true);
  expect(user.createdAt.toISOString()).toBe('2025-05-05T00:00:00.000Z');
  // MongoDB was only read: everything is still there
  expect(await mongo().collection(COLLECTIONS.card).countDocuments()).toBe(2);
});

test('rows that cannot be kept are left out with a reason, and the final check says they differ', async () => {
  const ids = await oldAccount();
  const stranger = new ObjectId();
  await put('card', [
    // A card whose binder does not exist
    { owner: ids.user, binder: new ObjectId(), page: 1, pocket: 3, name: 'Orphan', image: IMAGE },
    // A card on page 0 (pages start at 1)
    { owner: ids.user, binder: ids.binder, page: 0, pocket: 5, name: 'Page zero', image: IMAGE },
    // A card with a picture address that is not https
    { owner: ids.user, binder: ids.binder, page: 1, pocket: 4, name: 'Bad picture', image: 'http://x/y.jpg' },
  ]);
  // An account with no password and no Google, and the things it owned
  await put('user', [{ _id: stranger, email: 'broken@example.com', username: 'broken' }]);
  await put('binder', [{ owner: stranger, name: 'Lost' }]);
  const report = await copyAll({ mongo: mongo(), pg: db(), replace: true });
  expect(report.ok).toBe(false);
  expect(report.tables.users).toMatchObject({ read: 2, copied: 1, skipped: 1 });
  expect(report.tables.binders).toMatchObject({ read: 2, copied: 1, skipped: 1 });
  expect(report.tables.binder_cards).toMatchObject({ read: 5, copied: 2, skipped: 3 });
  const reasons = report.skipped.map((s) => s.reason).join(' | ');
  expect(reasons).toContain('its binder was not copied');
  expect(reasons).toContain('binder_cards_page');
  expect(reasons).toContain('binder_cards_image_https');
  // No email or name is ever in the report
  expect(JSON.stringify(report)).not.toContain('example.com');
  // The final check: this account has 5 card rows in MongoDB and 2 in Postgres
  expect(report.verification.mismatches).toContainEqual({ account: String(ids.user).slice(-6), kind: 'binderCards', mongo: { rows: 5, copies: 7 }, postgres: { rows: 2, copies: 4 } });
});

test('a practice run reads and reports but writes nothing', async () => {
  await oldAccount();
  const report = await copyAll({ mongo: mongo(), pg: db(), dryRun: true });
  expect(report.dryRun).toBe(true);
  expect(report.tables.binder_cards.copied).toBe(2);
  expect(await countRows(users)).toBe(0);
  expect(await countRows(binderCards)).toBe(0);
});

test('it refuses to write into tables that already have accounts, unless told to replace them', async () => {
  await oldAccount();
  await copyAll({ mongo: mongo(), pg: db(), replace: true });
  await expect(copyAll({ mongo: mongo(), pg: db() })).rejects.toThrow(/not empty/);
  // Replacing gives the same result again, with nothing doubled
  const again = await copyAll({ mongo: mongo(), pg: db(), replace: true });
  expect(again.ok).toBe(true);
  expect(await countRows(binderCards)).toBe(2);
  expect(await countRows(refreshTokens)).toBe(1);
  expect(await countRows(lists)).toBe(1);
});
