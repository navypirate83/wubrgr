/* =====================================================================
   TESTS: APP SETTINGS ROUTES
   Settings belong to the signed-in person: nothing saved yet reads back
   as null, a save reads back the same, bad values are refused, and one
   person never sees another's. Page layouts: an older app sends one
   layout (read back as the phone and the wide layout too); a newer app
   sends a phone and a wide layout, and the layout the cards are stored in
   can't be changed by it once the account has one.
   ===================================================================== */

import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

const GOOD = { theme: 'dark', hiddenFormats: ['pauper'], pageLayout: { across: 3, down: 3 } };
// What reading GOOD back gives: one layout means the phone and wide ones too,
// and no price store, binder views or sort sent means the defaults
const DEFAULTS = {
  priceStore: 'tcgplayer', phoneView: 'binder', wideView: 'binder', phoneListView: 'list', wideListView: 'list', binderSort: 'name', binderSortReversed: false, sortHeaders: true,
};
const GOOD_BACK = { ...GOOD, ...DEFAULTS, phoneLayout: GOOD.pageLayout, wideLayout: GOOD.pageLayout };
// A save from the newer app: the cards stored 4x4, a phone 3x3, a wide screen 5x4
const TWO = { ...GOOD, ...DEFAULTS, pageLayout: { across: 4, down: 4 }, phoneLayout: { across: 3, down: 3 }, wideLayout: { across: 5, down: 4 } };

test('needs a sign-in', async () => {
  expect((await request(app).get('/settings')).status).toBe(401);
  expect((await request(app).put('/settings').send(GOOD)).status).toBe(401);
});

test('nothing saved yet reads back as null', async () => {
  const user = await makeUser();
  const res = await request(app).get('/settings').set('Authorization', bearer(user));
  expect(res.status).toBe(200);
  expect(res.body.settings).toBeNull();
});

test('a save reads back the same, and a second save replaces it', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const saved = await request(app).put('/settings').set('Authorization', auth).send(GOOD);
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toEqual(GOOD_BACK);
  const read = await request(app).get('/settings').set('Authorization', auth);
  expect(read.body.settings).toEqual(GOOD_BACK);
  expect(read.body.savedAt).toBeTruthy();
  const changed = { theme: 'light', hiddenFormats: [], pageLayout: { across: 4, down: 4 } };
  await request(app).put('/settings').set('Authorization', auth).send(changed);
  expect((await request(app).get('/settings').set('Authorization', auth)).body.settings)
    .toEqual({ ...changed, ...DEFAULTS, phoneLayout: changed.pageLayout, wideLayout: changed.pageLayout });
});

test('a newer app saves a phone and a wide layout, and reads them back', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const saved = await request(app).put('/settings').set('Authorization', auth).send(TWO);
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toEqual(TWO);
  expect((await request(app).get('/settings').set('Authorization', auth)).body.settings).toEqual(TWO);
});

test('a newer app cannot change the layout the cards are stored in, but can change the other two', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  await request(app).put('/settings').set('Authorization', auth).send(TWO);
  // A device with out-of-date settings says the cards are stored 6x6, and
  // picks new phone and wide layouts
  const stale = { ...TWO, pageLayout: { across: 6, down: 6 }, phoneLayout: { across: 2, down: 2 }, wideLayout: { across: 6, down: 5 } };
  const res = await request(app).put('/settings').set('Authorization', auth).send(stale);
  expect(res.status).toBe(200);
  expect(res.body.settings.pageLayout).toEqual({ across: 4, down: 4 });
  expect(res.body.settings.phoneLayout).toEqual({ across: 2, down: 2 });
  expect(res.body.settings.wideLayout).toEqual({ across: 6, down: 5 });
});

test('an older app still sets the one layout, which replaces the newer ones', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  await request(app).put('/settings').set('Authorization', auth).send(TWO);
  const res = await request(app).put('/settings').set('Authorization', auth).send(GOOD);
  expect(res.status).toBe(200);
  expect(res.body.settings).toEqual(GOOD_BACK);
});

test('the price store is saved and read back, and an older app that sends none keeps it', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, priceStore: 'cardkingdom' });
  expect(saved.status).toBe(200);
  expect(saved.body.settings.priceStore).toBe('cardkingdom');
  // An older app saves again without a price store: the chosen one stays
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.status).toBe(200);
  expect(older.body.settings.theme).toBe('light');
  expect(older.body.settings.priceStore).toBe('cardkingdom');
  // Which of a store's prices to show is kept the same way
  const kind = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, cardkingdomPrice: 'buy' });
  expect(kind.body.settings.cardkingdomPrice).toBe('buy');
  const bad = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, tcgplayerPrice: 'buy' });
  expect(bad.status).toBe(400);
});

test('the binder views and sort are saved and read back, and an older app that sends none keeps them', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const mine = { phoneView: 'list', wideView: 'grid', phoneListView: 'grid', wideListView: 'list', binderSort: 'rarity', binderSortReversed: true, sortHeaders: false };
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine });
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toMatchObject(mine);
  // An older app saves again without them: the chosen ones stay
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.status).toBe(200);
  expect(older.body.settings).toMatchObject(mine);
});

test("card lists, decks and PRISM each have their own sort, saved and read back, and an older app that sends none keeps them", async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const mine = {
    binderSort: 'rarity', binderSortReversed: true,
    listSort: 'color', listSortReversed: false,
    deckSort: 'set', deckSortReversed: true,
    prismSort: 'type', prismSortReversed: true,
  };
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine });
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toMatchObject(mine);
  // PRISM can start at "shared" (shared cards first)
  const shared = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine, prismSort: 'shared', prismSortReversed: false });
  expect(shared.body.settings.prismSort).toBe('shared');
  // The "most shared, then by deck" sort is saved too
  const byDecks = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine, prismSort: 'decks', prismSortReversed: false });
  expect(byDecks.status).toBe(200);
  expect(byDecks.body.settings.prismSort).toBe('decks');
  // (back to "shared" for the check below)
  await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine, prismSort: 'shared', prismSortReversed: false });
  // An older app saves again without them: the chosen ones stay
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.status).toBe(200);
  expect(older.body.settings).toMatchObject({ ...mine, prismSort: 'shared', prismSortReversed: false });
});

test('the "then by" sorts of binders, card lists and decks are saved and read back, kept by an older app, and bad ones are refused', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const mine = { binderThen: 'price', listThen: 'rarity:r', deckThen: 'value' };
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine });
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toMatchObject(mine);
  // "none" switches one off
  const cleared = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine, binderThen: 'none' });
  expect(cleared.body.settings.binderThen).toBe('none');
  // An older app saves again without them: the chosen ones stay
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.body.settings).toMatchObject({ binderThen: 'none', listThen: 'rarity:r', deckThen: 'value' });
  // A made-up sort, a sort with no "then by" (name), or something that isn't text is refused
  for (const bad of [{ binderThen: 'luck' }, { listThen: 'name' }, { deckThen: 'price:x' }, { deckThen: 5 }]) {
    const refused = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...bad });
    expect(refused.status).toBe(400);
  }
});

test("the Binders, Lists, Decks and PRISM pages each save their own sort (and reversed)", async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const mine = { shelfBinders: 'name:r', shelfLists: 'cards', shelfDecks: 'legal', shelfPrisms: 'work:r' };
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine });
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toMatchObject(mine);
  // An older app saves again without them: they stay
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.body.settings).toMatchObject(mine);
  // A sort a page doesn't have is refused (binders have no format sort, "My own order" can't be reversed)
  for (const bad of [{ shelfBinders: 'format' }, { shelfDecks: 'mine:r' }, { shelfLists: 'luck' }, { shelfPrisms: 5 }]) {
    const refused = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...bad });
    expect(refused.status).toBe(400);
  }
});

test("a PRISM set's Decks tab saves its own order", async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, shelfPrismDecks: 'common:r' });
  expect(saved.status).toBe(200);
  expect(saved.body.settings.shelfPrismDecks).toBe('common:r');
  // An older app saves again without it: it stays
  const older = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, theme: 'light' });
  expect(older.body.settings.shelfPrismDecks).toBe('common:r');
  // "By slot" and the Decks page's order can't be reversed, and the other pages' sorts aren't offered here
  for (const bad of ['slot:r', 'page:r', 'mine', 'format', 5]) {
    const refused = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, shelfPrismDecks: bad });
    expect(refused.status).toBe(400);
  }
});

test('the price change sort is saved for cards and for the Binders page, and no other page has it', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const mine = { binderSort: 'change', binderSortReversed: true, listSort: 'change', deckSort: 'change', shelfBinders: 'change:r' };
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...mine });
  expect(saved.status).toBe(200);
  expect(saved.body.settings).toMatchObject(mine);
  // PRISM's Cards tab and the Lists page don't have it
  for (const bad of [{ prismSort: 'change' }, { shelfLists: 'change' }, { shelfDecks: 'change:r' }]) {
    const refused = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...bad });
    expect(refused.status).toBe(400);
  }
});

test('an account that never saved the new sorts leaves them out of the answer', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const saved = await request(app).put('/settings').set('Authorization', auth).send(GOOD);
  expect(saved.status).toBe(200);
  for (const name of ['listSort', 'deckSort', 'prismSort', 'listSortReversed', 'deckSortReversed', 'prismSortReversed']) {
    expect(saved.body.settings[name]).toBeUndefined();
  }
});

test('bad values are refused and nothing is saved', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  const bad = [
    { ...GOOD, theme: 'purple' },
    { ...GOOD, hiddenFormats: 'pauper' },
    { ...GOOD, hiddenFormats: [5] },
    { ...GOOD, pageLayout: { across: 9, down: 3 } },
    { ...GOOD, pageLayout: { across: 2.5, down: 3 } },
    { theme: 'dark' },
    // a store that isn't one of the three
    { ...GOOD, priceStore: 'ebay' },
    { ...GOOD, priceStore: 5 },
    // a view or sort that doesn't exist
    { ...GOOD, phoneView: 'table' },
    { ...GOOD, wideView: 3 },
    // a card list has no Binder view
    { ...GOOD, phoneListView: 'binder' },
    { ...GOOD, binderSort: 'luck' },
    { ...GOOD, binderSortReversed: 'yes' },
    // the other sorts: a made-up one, price for PRISM (it has none), "shared" for a deck, a non-yes/no flag
    { ...GOOD, listSort: 'luck' },
    { ...GOOD, deckSort: 'shared' },
    { ...GOOD, prismSort: 'price' },
    { ...GOOD, prismSort: 'luck' },
    { ...GOOD, listSortReversed: 'yes' },
    { ...GOOD, deckSortReversed: 1 },
    { ...GOOD, prismSortReversed: 'no' },
    { ...GOOD, sortHeaders: 'no' },
    { ...GOOD, comboCheck: 'yes' },
    // the phone and wide layouts: only one of them, or a bad one
    { ...GOOD, phoneLayout: { across: 3, down: 3 } },
    { ...GOOD, wideLayout: { across: 3, down: 3 } },
    { ...TWO, phoneLayout: { across: 0, down: 3 } },
    { ...TWO, wideLayout: { across: 3, down: 7 } },
    { ...TWO, wideLayout: 'big' },
  ];
  for (const body of bad) {
    expect((await request(app).put('/settings').set('Authorization', auth).send(body)).status).toBe(400);
  }
  expect((await request(app).get('/settings').set('Authorization', auth)).body.settings).toBeNull();
});

test("one person never sees another person's settings", async () => {
  const a = await makeUser();
  const b = await makeUser();
  await request(app).put('/settings').set('Authorization', bearer(a)).send(GOOD);
  expect((await request(app).get('/settings').set('Authorization', bearer(b))).body.settings).toBeNull();
});

// How many cards sit across the Grid: a phone-sized window shows 1 to 4, a wide one 2 to 12
test('cards across is kept when sent, left out when never saved, and refused when out of range', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  // Never saved: not in the answer (the app keeps its own)
  const first = await request(app).put('/settings').set('Authorization', auth).send(GOOD);
  expect(first.body.settings.phoneAcross).toBeUndefined();
  const saved = await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, phoneAcross: 2, wideAcross: 9 });
  expect(saved.status).toBe(200);
  expect([saved.body.settings.phoneAcross, saved.body.settings.wideAcross]).toEqual([2, 9]);
  // An older app that leaves them out keeps what was saved
  const older = await request(app).put('/settings').set('Authorization', auth).send(GOOD);
  expect([older.body.settings.phoneAcross, older.body.settings.wideAcross]).toEqual([2, 9]);
  for (const bad of [{ phoneAcross: 7 }, { phoneAcross: 0 }, { wideAcross: 1 }, { wideAcross: 13 }, { wideAcross: 4.5 }, { phoneAcross: '3' }]) {
    expect((await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...bad })).status).toBe(400);
  }
});

test('the newer Shelf sorts are accepted (and the older ones still are)', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  for (const body of [{ shelfBinders: 'value' }, { shelfBinders: 'colour:r' }, { shelfBinders: 'icon' }, { shelfBinders: 'mine' }, { shelfBinders: 'used' }, { shelfLists: 'value' }]) {
    expect((await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, ...body })).status).toBe(200);
  }
  expect((await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, shelfDecks: 'colour' })).status).toBe(400);
});

// The combo check switch is saved with the account like the other settings, and an older app that leaves it out keeps the saved one
test('the combo check switch is saved and kept when an older app leaves it out', async () => {
  const user = await makeUser();
  const auth = bearer(user);
  expect((await request(app).put('/settings').set('Authorization', auth).send({ ...GOOD, comboCheck: false })).status).toBe(200);
  expect((await request(app).get('/settings').set('Authorization', auth)).body.settings.comboCheck).toBe(false);
  expect((await request(app).put('/settings').set('Authorization', auth).send(GOOD)).status).toBe(200);
  expect((await request(app).get('/settings').set('Authorization', auth)).body.settings.comboCheck).toBe(false);
});
