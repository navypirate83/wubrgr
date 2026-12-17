/* =====================================================================
   TESTS: A CHAT ASSISTANT CHANGING DECKS
   The promises:
   - Nothing changes until the PERSON switches editing on, for the account
     and for that deck, and only the app's own login can flip a switch (a
     chat assistant's token is refused there, and it has no tool for it).
   - Switching either off stops the very next change.
   - A card taken out moves to the maybe board; nothing is ever deleted.
   - The deck's card rule (owned / chosen binders) is enforced; the budget is
     only reported.
   - Every change can be undone by the person, and only by them.
   - One account never sees or changes another's.
   Card names are looked up in a pretend list, and prices in pretend files.
   ===================================================================== */

import { createHash } from 'node:crypto';
import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer, aCard } from '../helpers/users.js';
import { chatCards } from '../../utils/chatCards.js';
import { priceFiles } from '../../utils/priceFiles.js';
import { plainName } from '../../utils/localCombos.js';

beforeAll(connectTestDb);
afterEach(async () => { chatCards.clear(); await clearTestDb(); });
afterAll(disconnectTestDb);

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'q'.repeat(60);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const AI_HEADERS = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' };

// A pretend card, the way the server's own lookup hands one back
const uuid = (n) => `${String(n).padStart(8, '0')}-0000-0000-0000-000000000000`;
const print = (n, name, more = {}) => ({
  id: uuid(n), name, set: 'tst', set_name: 'Test Set', collector_number: String(n), rarity: 'rare', mana_cost: '{1}{R}', cmc: 2, colors: ['R'], color_identity: ['R'],
  type_line: 'Creature — Goblin', released_at: '2026-01-01', image_uris: { normal: `https://cards.scryfall.io/normal/front/0/0/${uuid(n)}.jpg` }, ...more,
});
const PRINTS = [
  print(1, 'Goblin Guide'), print(2, 'Sol Ring', { mana_cost: '{1}', colors: [], color_identity: [], type_line: 'Artifact' }), print(3, 'Shock'),
  print(4, 'Krenko, Mob Boss', { type_line: 'Legendary Creature — Goblin Warrior' }), print(5, 'Muxus, Goblin Grandee', { type_line: 'Legendary Creature — Goblin Noble' }),
  print(6, 'Tana, the Bloodsower', { type_line: 'Legendary Creature — Elf Druid', keywords: ['Partner'], oracle_text: 'Partner' }),
  print(7, 'Tymna the Weaver', { type_line: 'Legendary Creature — Human Cleric', keywords: ['Partner'], oracle_text: 'Partner' }),
  print(8, 'Lightning Bolt'),
];
// Most tests here are about saving and moving cards, and add several copies, so these pretend cards say they
// may be repeated. (The one-copy rule has its own test at the end.)
const REPEATABLE = new Set(['Goblin Guide', 'Sol Ring', 'Shock', 'Lightning Bolt']);
const pretend = async (name) => {
  const found = PRINTS.find((one) => plainName(one.name) === plainName(name));
  if (!found) return null;
  return REPEATABLE.has(found.name) ? { ...found, oracle_text: `A deck can have any number of cards named ${found.name}.` } : found;
};
const usePretendCards = () => chatCards.use(pretend);

// Pretend price files: card n costs n dollars (not foil)
async function withPrices(run) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: true,
    json: async () => (String(url).endsWith('info.json') ? { built: '2026-12-17T06:00:00Z' } : Object.fromEntries(PRINTS.map((one, i) => [one.id, { n: Array(9).fill(i + 1) }]))),
  });
  priceFiles.clear();
  try { return await run(); } finally { globalThis.fetch = real; priceFiles.clear(); }
}

// Sign in as a chat assistant for this person; returns the access token
async function chatToken(user) {
  const reg = (await request(app).post('/oauth/register').send({ client_name: 'Claude', redirect_uris: [REDIRECT] })).body;
  const asked = { client_id: reg.client_id, redirect_uri: REDIRECT, state: 's', code_challenge: CHALLENGE, resource: 'https://api.navypirate83.com/mcp' };
  const yes = await request(app).post('/oauth/consent').set('Authorization', bearer(user)).send({ ...asked, approve: true });
  const code = new URL(yes.body.redirect).searchParams.get('code');
  const tokens = await request(app).post('/oauth/token').type('form').send({
    grant_type: 'authorization_code', code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: VERIFIER,
  });
  return tokens.body.access_token;
}
const callTool = (token, name, args = {}) => request(app).post('/mcp').set(AI_HEADERS).set('Authorization', `Bearer ${token}`)
  .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const textOf = (res) => res.body.result.content.map((part) => part.text).join('\n');
const failed = (res) => res.body.result.isError === true;

// The deck's cards as the app would read them: [[zone, count, name], ...]
async function deckCards(auth, id) {
  const cards = (await request(app).get(`/decks/${id}/cards`).set('Authorization', auth)).body;
  return cards.map((card) => [card.zone ?? 'main', card.count, card.name]);
}
const inZone = (cards, zone) => cards.filter((one) => one[0] === zone).map((one) => `${one[1]}x ${one[2]}`).sort();

// A person with a Commander deck (Krenko + 4 Goblin Guide + Sol Ring, Shock in the sideboard) and a chat connection.
// "open" switches editing on for the account and that deck.
async function setUp({ open = true } = {}) {
  usePretendCards();
  const user = await makeUser();
  const auth = bearer(user);
  const deck = (await request(app).post('/decks').set('Authorization', auth).send({ name: 'Krenko Goblins', format: 'commander' })).body;
  const dc = (n, extra = {}) => {
    const { page, pocket, ...rest } = aCard(1, 1, { name: PRINTS[n - 1].name, set: 'tst', number: String(n), image: PRINTS[n - 1].image_uris.normal, manaCost: '{1}{R}', typeLine: 'Creature', ...extra });
    return rest;
  };
  await request(app).put(`/decks/${deck._id}/cards`).set('Authorization', auth).send({ cards: [
    dc(4, { zone: 'command', slot: 0, count: 1 }), dc(1, { count: 4 }), dc(2, { count: 1 }), dc(3, { zone: 'side', count: 2 }),
  ] });
  if (open) {
    await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: true });
    await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ editable: true });
  }
  return { user, auth, deck, token: await chatToken(user) };
}

// Put cards in a new binder: [[print number, copies], ...]
async function makeBinder(auth, name, cards) {
  const binder = (await request(app).post('/binders').set('Authorization', auth).send({ name })).body;
  const list = cards.map(([n, count], i) => aCard(1, i + 1, { name: PRINTS[n - 1].name, set: 'tst', number: String(n), count, image: PRINTS[n - 1].image_uris.normal }));
  expect((await request(app).put(`/binders/${binder._id}/cards`).set('Authorization', auth).send({ cards: list })).status).toBe(200);
  return binder;
}

/* ---------- the switches ---------- */

test('with editing off (the start), every changing tool is refused and nothing changes', async () => {
  const { auth, deck, token } = await setUp({ open: false });
  const before = await deckCards(auth, deck._id);
  const tries = [
    ['add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }],
    ['remove_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Sol Ring' }] }],
    ['move_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }], to: 'main' }],
    ['set_deck_commander', { deck: 'Krenko Goblins', card: 'Muxus, Goblin Grandee' }],
    ['set_deck_bracket', { deck: 'Krenko Goblins', bracket: 3 }],
    ['set_deck_rules', { deck: 'Krenko Goblins', budget: 50 }],
    ['create_deck', { name: 'Made in chat' }],
  ];
  for (const [name, args] of tries) {
    const out = await callTool(token, name, args);
    expect(failed(out)).toBe(true);
    expect(textOf(out)).toContain('Deck editing is switched off');
  }
  expect(await deckCards(auth, deck._id)).toEqual(before);
  expect((await request(app).get('/decks').set('Authorization', auth)).body).toHaveLength(1);
  const state = (await request(app).get('/chat-access').set('Authorization', auth)).body;
  expect(state).toMatchObject({ deckEditing: false, newDecks: true });
  expect(state.decks[0]).toMatchObject({ name: 'Krenko Goblins', editable: false, madeByChat: false, rules: { pool: 'any', binders: [], budget: null, freeBasics: true }, changes: [] });
  // Looking still works, and says the deck is look only
  expect(textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins' }))).toContain('This deck is look only');
  expect(textOf(await callTool(token, 'list_decks'))).toContain('Deck editing is off');
});

test('the account switch alone is not enough: each deck has its own switch', async () => {
  const { auth, deck, token } = await setUp({ open: false });
  await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: true });
  const out = await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  expect(failed(out)).toBe(true);
  expect(textOf(out)).toContain('"Krenko Goblins" is look only');
  expect(inZone(await deckCards(auth, deck._id), 'main')).not.toContain('1x Lightning Bolt');
  // And the deck switch alone (with the account switch off) is not enough either
  await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: false });
  await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ editable: true });
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }))).toContain('Deck editing is switched off');
});

test('only the app\'s own login can flip a switch: a chat token and a visitor are refused', async () => {
  const { auth, deck, token } = await setUp({ open: false });
  for (const who of [`Bearer ${token}`, null]) {
    const as = (req) => (who ? req.set('Authorization', who) : req);
    expect((await as(request(app).get('/chat-access'))).status).toBe(401);
    expect((await as(request(app).put('/chat-access')).send({ deckEditing: true })).status).toBe(401);
    expect((await as(request(app).put(`/chat-access/decks/${deck._id}`)).send({ editable: true })).status).toBe(401);
    expect((await as(request(app).post(`/chat-access/decks/${deck._id}/undo`)).send({ change: 'a'.repeat(24) })).status).toBe(401);
  }
  expect((await request(app).get('/chat-access').set('Authorization', auth)).body.deckEditing).toBe(false);
  // Bad values are refused, and someone else's deck looks like one that doesn't exist
  expect((await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: 'yes' })).status).toBe(400);
  expect((await request(app).put('/chat-access').set('Authorization', auth).send({})).status).toBe(400);
  const other = bearer(await makeUser());
  expect((await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', other).send({ editable: true })).status).toBe(404);
  expect((await request(app).get('/chat-access').set('Authorization', other)).body.decks).toEqual([]);
});

test('switching the deck or the account off stops the very next change', async () => {
  const { auth, deck, token } = await setUp();
  const add = () => callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  expect(failed(await add())).toBe(false);
  await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ editable: false });
  expect(failed(await add())).toBe(true);
  await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ editable: true });
  await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: false });
  expect(failed(await add())).toBe(true);
  expect(inZone(await deckCards(auth, deck._id), 'main')).toContain('1x Lightning Bolt');
});

/* ---------- cards ---------- */

test('add_deck_cards adds real cards the way the app saves them, and says what it could not find', async () => {
  const { auth, deck, token } = await setUp();
  const out = await callTool(token, 'add_deck_cards', { deck: 'krenko goblins', cards: [{ name: 'lightning bolt' }, { name: 'Goblin Guide', count: 2 }, { name: 'Not A Real Card' }] });
  expect(failed(out)).toBe(false);
  const said = textOf(out);
  expect(said).toContain('Added 3 cards in "Krenko Goblins".');
  expect(said).toContain('Added: Lightning Bolt; 2x Goblin Guide.');
  expect(said).toContain('- Not A Real Card: no card with that name was found');
  expect(said).toContain('Main deck 8, commander 1, sideboard 2.');
  // The same printing joined the entry that was there; the new card has the app's notes
  expect(inZone(await deckCards(auth, deck._id), 'main')).toEqual(['1x Lightning Bolt', '1x Sol Ring', '6x Goblin Guide']);
  const bolt = (await request(app).get(`/decks/${deck._id}/cards`).set('Authorization', auth)).body.find((card) => card.name === 'Lightning Bolt');
  expect(bolt).toMatchObject({ set: 'tst', number: '8', manaCost: '{1}{R}', typeLine: 'Creature — Goblin', foil: false });
  expect(bolt.extra).toMatchObject({ Colors: 'R', 'Color identity': 'R', Rarity: 'rare', 'Set name': 'Test Set', 'Mana value': '2' });
  expect(bolt.image).toContain(uuid(8));
  // Nothing found at all: nothing changed, and no change is logged
  const none = textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Nope' }] }));
  expect(none).toContain('Nothing was changed.');
  expect((await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0].changes).toHaveLength(1);
});

test('remove_deck_cards moves cards to the maybe board (never deletes), and move_deck_cards brings them back', async () => {
  const { auth, deck, token } = await setUp();
  const total = (cards) => cards.reduce((sum, one) => sum + one[1], 0);
  const before = await deckCards(auth, deck._id);
  const out = textOf(await callTool(token, 'remove_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Goblin Guide', count: 3 }, { name: 'Shock' }, { name: 'Krenko, Mob Boss' }, { name: 'Opt' }] }));
  expect(out).toContain('Moved 5 cards to the maybe board in "Krenko Goblins".');
  expect(out).toContain('- Krenko, Mob Boss: is in the command zone');
  expect(out).toContain('- Opt: is not in the deck');
  let now = await deckCards(auth, deck._id);
  expect(total(now)).toBe(total(before));
  expect(inZone(now, 'maybe')).toEqual(['2x Shock', '3x Goblin Guide']);
  expect(inZone(now, 'main')).toEqual(['1x Goblin Guide', '1x Sol Ring']);
  expect(inZone(now, 'side')).toEqual([]);
  // Asking again says it is already there
  expect(textOf(await callTool(token, 'remove_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }] }))).toContain('is already in the maybe board');
  // Back into the main deck (from the maybe board first), and into the sideboard
  expect(textOf(await callTool(token, 'move_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Goblin Guide', count: 2 }], to: 'main' }))).toContain('Moved 2 cards to the main deck');
  await callTool(token, 'move_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock', count: 1 }], to: 'side', from: 'maybe' });
  now = await deckCards(auth, deck._id);
  expect(inZone(now, 'main')).toEqual(['1x Sol Ring', '3x Goblin Guide']);
  expect(inZone(now, 'maybe')).toEqual(['1x Goblin Guide', '1x Shock']);
  expect(inZone(now, 'side')).toEqual(['1x Shock']);
  expect(total(now)).toBe(total(before));
  expect(failed(await callTool(token, 'move_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }], to: 'side', from: 'side' }))).toBe(true);
});

test('the deck\'s card rule: only owned cards, or only chosen binders, with copies counted', async () => {
  const { auth, deck, token } = await setUp();
  await makeBinder(auth, 'Trade', [[8, 1]]);
  const staples = await makeBinder(auth, 'Staples', [[3, 3]]);
  // The person asks in chat for "owned only": saved on the deck
  const set = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', cards_from: 'owned' }));
  expect(set).toContain('Cards that may be added: only cards in your binders. Budget: none.');
  let out = textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt', count: 2 }, { name: 'Muxus, Goblin Grandee' }, { name: 'Shock' }] }));
  expect(out).toContain('- Lightning Bolt: only 1 in your binders, and the deck would need 2');
  expect(out).toContain('- Muxus, Goblin Grandee: not in your binders');
  // Shock: 3 owned, 2 already in the sideboard, so one more fits (and a second would not)
  expect(out).toContain('Added: Shock.');
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }] }))).toContain('only 3 in your binders, and the deck would need 4');
  // Only one binder: by name, part of a name, any capitals
  out = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', binders: ['stap'] }));
  expect(out).toContain('only cards in "Staples"');
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }))).toContain('not in the chosen binder');
  expect(failed(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', binders: ['No Such Binder'] }))).toBe(true);
  // The app sees the same rules, and the person can clear them there
  let state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  expect(state.rules).toEqual({ pool: 'binders', binders: [staples._id], budget: null, freeBasics: true });
  expect(textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins' }))).toContain('Rules the person set for chat: Cards that may be added: only cards in "Staples".');
  const cleared = await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ rules: { pool: 'any' } });
  expect(cleared.body.rules).toEqual({ pool: 'any', binders: [], budget: null, freeBasics: true });
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }))).toContain('Added: Lightning Bolt.');
  // The app can't name someone else's binder, or a nonsense rule
  const others = await makeBinder(bearer(await makeUser()), 'Theirs', [[1, 1]]);
  expect((await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ rules: { binders: [others._id] } })).status).toBe(400);
  expect((await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ rules: { pool: 'all' } })).status).toBe(400);
  state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  expect(state.rules.pool).toBe('any');
});

test('a budget is reported after each change, and never stops one', async () => withPrices(async () => {
  const { token } = await setUp();
  // The deck: Krenko $4 + 4 Goblin Guide $1 + Sol Ring $2 + 2 Shock $3 = $16
  expect(textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', budget: 20 }))).toContain('Budget: $20.00');
  let out = textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Sol Ring' }] }));
  expect(out).toContain('The deck is at $18.00, within its $20.00 budget.');
  out = textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }));
  expect(out).toContain('Added: Lightning Bolt.');
  expect(out).toContain('The deck is at $26.00: $6.00 OVER its $20.00 budget.');
  // The maybe board is not part of the deck's cost
  out = textOf(await callTool(token, 'remove_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] }));
  expect(out).toContain('The deck is at $18.00, within');
  expect(textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', budget: null }))).toContain('Budget: none');
}));

/* ---------- the commander and the bracket ---------- */

test('set_deck_commander swaps the commander: the old one goes to the maybe board, or the main deck if asked', async () => {
  const { auth, deck, token } = await setUp();
  let out = textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Muxus, Goblin Grandee' }));
  expect(out).toContain('Changed the commander to Muxus, Goblin Grandee in "Krenko Goblins".');
  expect(out).toContain('Krenko, Mob Boss moved to the maybe board.');
  let now = await deckCards(auth, deck._id);
  expect(inZone(now, 'command')).toEqual(['1x Muxus, Goblin Grandee']);
  expect(inZone(now, 'maybe')).toEqual(['1x Krenko, Mob Boss']);
  // Back again, this time sending the old one into the main deck; Krenko comes up off the maybe board (no second copy is made)
  out = textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Krenko, Mob Boss', old_commander_to: 'main' }));
  expect(out).toContain('Muxus, Goblin Grandee moved to the main deck.');
  now = await deckCards(auth, deck._id);
  expect(inZone(now, 'command')).toEqual(['1x Krenko, Mob Boss']);
  expect(inZone(now, 'maybe')).toEqual([]);
  expect(inZone(now, 'main')).toContain('1x Muxus, Goblin Grandee');
  // The same commander again: nothing to do. A second spot: only when the commander's abilities allow one.
  expect(textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Krenko, Mob Boss' }))).toContain('already in that spot');
  expect(textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Tana, the Bloodsower', spot: 2 }))).toContain('has no ability that allows a second commander');
  // Two partners; then a commander that can't have a partner sends the partner out too
  await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Tana, the Bloodsower' });
  expect(textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Tymna the Weaver', spot: 2 }))).toContain('Put Tymna the Weaver in the second command zone spot');
  const saved = (await request(app).get(`/decks/${deck._id}/cards`).set('Authorization', auth)).body.filter((card) => card.zone === 'command');
  expect(saved.map((card) => [card.name, card.slot, card.count, card.extra.Pairing])).toEqual([['Tana, the Bloodsower', 0, 1, '[{"kind":"partner"}]'], ['Tymna the Weaver', 1, 1, '[{"kind":"partner"}]']]);
  out = textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Krenko, Mob Boss' }));
  expect(out).toContain('Tana, the Bloodsower moved to the maybe board.');
  expect(out).toContain('Tymna the Weaver moved to the maybe board.');
  expect(inZone(await deckCards(auth, deck._id), 'command')).toEqual(['1x Krenko, Mob Boss']);
  // A format with no command zone
  const burn = (await request(app).post('/decks').set('Authorization', auth).send({ name: 'Burn', format: 'modern' })).body;
  await request(app).put(`/chat-access/decks/${burn._id}`).set('Authorization', auth).send({ editable: true });
  expect(textOf(await callTool(token, 'set_deck_commander', { deck: 'Burn', card: 'Krenko, Mob Boss' }))).toContain('has no command zone');
  expect(textOf(await callTool(token, 'set_deck_bracket', { deck: 'Burn', bracket: 2 }))).toContain('Only Commander decks have brackets');
});

test('set_deck_bracket sets and clears the bracket, and the name and format are never touched', async () => {
  const { auth, deck, token } = await setUp();
  expect(textOf(await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 3 }))).toContain('Set the bracket to 3 in "Krenko Goblins".');
  let saved = (await request(app).get(`/decks/${deck._id}`).set('Authorization', auth)).body;
  expect(saved).toMatchObject({ name: 'Krenko Goblins', format: 'commander', bracket: 3 });
  expect(textOf(await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 3 }))).toContain('Nothing was changed');
  await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: null });
  saved = (await request(app).get(`/decks/${deck._id}`).set('Authorization', auth)).body;
  expect(saved.bracket).toBeUndefined();
  const bad = await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 9 });
  expect(bad.body.error ?? bad.body.result.isError).toBeTruthy();
});

/* ---------- new decks ---------- */

test('create_deck makes a deck that starts open to chat, only while "make new decks" is on', async () => {
  const { auth, token } = await setUp();
  const out = textOf(await callTool(token, 'create_deck', { name: 'Budget Goblins', format: 'commander', bracket: 2 }));
  expect(out).toContain('Made the deck "Budget Goblins" (commander).');
  // The chat app is told to pass on that the name can only be changed in the app from here on (it has no tool to rename)
  expect(out).toContain("the name can now only be changed in WUBRG'r itself");
  const state = (await request(app).get('/chat-access').set('Authorization', auth)).body;
  expect(state.decks.find((one) => one.name === 'Budget Goblins')).toMatchObject({ editable: true, madeByChat: true });
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Budget Goblins', cards: [{ name: 'Goblin Guide' }] }))).toContain('Added 1 card in "Budget Goblins".');
  // The same name again, and a format that doesn't exist
  expect(textOf(await callTool(token, 'create_deck', { name: 'budget goblins' }))).toContain('already a deck called');
  expect(failed(await callTool(token, 'create_deck', { name: 'Odd', format: 'not-a-format' }))).toBe(true);
  // The person switches the new deck off, and it is look only again
  const made = state.decks.find((one) => one.name === 'Budget Goblins');
  await request(app).put(`/chat-access/decks/${made.id}`).set('Authorization', auth).send({ editable: false });
  expect(failed(await callTool(token, 'add_deck_cards', { deck: 'Budget Goblins', cards: [{ name: 'Shock' }] }))).toBe(true);
  // "Make new decks" off: editing other decks still works, making one doesn't
  await request(app).put('/chat-access').set('Authorization', auth).send({ newDecks: false });
  expect(textOf(await callTool(token, 'create_deck', { name: 'Another' }))).toContain('Making new decks from chat is switched off');
  expect(failed(await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 4 }))).toBe(false);
  expect((await request(app).get('/decks').set('Authorization', auth)).body.map((one) => one.name).sort()).toEqual(['Budget Goblins', 'Krenko Goblins']);
});

/* ---------- the change log and undo ---------- */

test('every change is logged with who made it, and the person can undo back to before any of them', async () => {
  const { auth, deck, token } = await setUp();
  const start = await deckCards(auth, deck._id);
  await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  const afterFirst = await deckCards(auth, deck._id);
  await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 4 });
  await callTool(token, 'remove_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Sol Ring' }] });
  // A change to the rules is listed too
  await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', budget: 80 });
  let state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  expect(state.changes.map((one) => [one.summary, one.madeBy])).toEqual([
    ['Changed the rules: budget from none to $80.00', 'Claude'], ['Moved 1 card to the maybe board', 'Claude'], ['Set the bracket to 4', 'Claude'], ['Added 1 card', 'Claude'],
  ]);
  // The copy of the deck is never sent to the app with the list
  expect(Object.keys(state.changes[0]).sort()).toEqual(['at', 'id', 'madeBy', 'summary']);
  // Someone else can't undo it; a made-up id finds nothing
  const other = bearer(await makeUser());
  expect((await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', other).send({ change: state.changes[2].id })).status).toBe(404);
  expect((await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: 'f'.repeat(24) })).status).toBe(404);
  expect((await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({})).status).toBe(404);
  // Undo the bracket change: the deck is as it was just before it (the later change goes too), and both leave the log
  const undone = await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: state.changes[2].id });
  expect(undone.status).toBe(200);
  expect(undone.body.changes.map((one) => one.summary)).toEqual(['Added 1 card']);
  expect(await deckCards(auth, deck._id)).toEqual(afterFirst);
  expect((await request(app).get(`/decks/${deck._id}`).set('Authorization', auth)).body.bracket).toBeUndefined();
  // The budget was changed after it, so that goes back too; the switch is never touched
  expect(undone.body).toMatchObject({ editable: true, rules: { budget: null } });
  // Undo the first one: back to the very start, exactly
  state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: state.changes[0].id });
  expect(await deckCards(auth, deck._id)).toEqual(start);
  const cards = (await request(app).get(`/decks/${deck._id}/cards`).set('Authorization', auth)).body;
  expect(cards.find((card) => card.zone === 'command')).toMatchObject({ name: 'Krenko, Mob Boss', slot: 0 });
  expect((await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0].changes).toEqual([]);
});

test('only the newest ten changes of a deck are kept, and deleting the deck removes them', async () => {
  const { auth, deck, token } = await setUp();
  for (let i = 0; i < 12; i += 1) await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: (i % 5) + 1 });
  const { changes } = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  expect(changes).toHaveLength(10);
  expect(changes[0].summary).toBe('Set the bracket to 2');
  expect((await request(app).delete(`/decks/${deck._id}`).set('Authorization', auth)).status).toBe(204);
  expect((await request(app).get('/chat-access').set('Authorization', auth)).body.decks).toEqual([]);
});

/* ---------- looking: what is owned, what is missing, and prices ---------- */

test('get_deck marks what is not owned and shows prices when asked; list_decks says which decks chat can change', async () => withPrices(async () => {
  const { auth, token } = await setUp();
  await makeBinder(auth, 'Trade', [[1, 4], [4, 1]]);
  // Sol Ring owned only as another printing
  const binder = (await request(app).post('/binders').set('Authorization', auth).send({ name: 'Old' })).body;
  await request(app).put(`/binders/${binder._id}/cards`).set('Authorization', auth).send({ cards: [aCard(1, 1, { name: 'Sol Ring', set: 'lea', number: '270' })] });
  const plain = textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins' }));
  expect(plain).toContain('1x Krenko, Mob Boss {1}{R} - Creature\n');
  expect(plain).toContain('4x Goblin Guide {1}{R} - Creature\n');
  expect(plain).toContain('1x Sol Ring {1}{R} - Creature [owned as another printing]');
  expect(plain).toContain('2x Shock {1}{R} - Creature [not owned]');
  expect(plain).toContain('You may change this deck (cards, commander and bracket).');
  expect(plain).not.toContain('$');
  const priced = textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins', prices: true }));
  expect(priced).toContain('2x Shock {1}{R} - Creature $3.00 [not owned]');
  expect(priced).toContain('Deck total: $16.00 (TCGplayer Market; the maybe board is not counted). Cards not owned: $6.00.');
  const list = textOf(await callTool(token, 'list_decks'));
  expect(list).toContain('- Krenko Goblins (commander): 4 cards; chat can change it');
  expect(list).toContain('Deck editing is on');
}));

test('a price question can name another store, without changing the person\'s setting', async () => withPrices(async () => {
  const { auth, token } = await setUp({ open: false });
  const ck = textOf(await callTool(token, 'deck_missing_cards', { deck: 'Krenko Goblins', store: 'cardkingdom' }));
  expect(ck).toContain('To finish the deck: $16.00 (Card Kingdom Retail prices');
  const euros = textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins', store: 'cardmarket', price: 'low' }));
  expect(euros).toContain('Deck total: \u20ac16.00 (Cardmarket Low;');
  expect(textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins', price: 'high' }))).toContain('(TCGplayer High;');
  await makeBinder(auth, 'Trade', [[1, 4]]);
  expect(textOf(await callTool(token, 'collection_value', { store: 'cardkingdom', price: 'buy' }))).toContain('Card Kingdom Buy prices');
  // A price that store doesn't have
  const wrong = await callTool(token, 'collection_value', { store: 'cardmarket', price: 'market' });
  expect(failed(wrong)).toBe(true);
  expect(textOf(wrong)).toContain('Cardmarket has no "market" price');
  // Nothing was saved: the next question uses the person's own choice again
  expect(textOf(await callTool(token, 'collection_value'))).toContain('TCGplayer Market prices');
}));

test('deck_missing_cards lists what the binders lack, with prices and a total, for every binder or the ones named', async () => withPrices(async () => {
  const { auth, token } = await setUp({ open: false });
  const none = textOf(await callTool(token, 'deck_missing_cards', { deck: 'Krenko Goblins' }));
  expect(none).toContain('Krenko Goblins: 8 cards not in your binders (4 different).');
  expect(none).toContain('- 4x Goblin Guide: $1.00 each');
  expect(none).toContain('- 1x Krenko, Mob Boss: $4.00');
  expect(none).toContain('To finish the deck: $16.00 (TCGplayer Market prices from 2026-12-17');
  await makeBinder(auth, 'Trade', [[1, 3], [4, 1]]);
  await makeBinder(auth, 'Staples', [[2, 1], [3, 2], [1, 1]]);
  const some = textOf(await callTool(token, 'deck_missing_cards', { deck: 'Krenko Goblins', binders: ['Trade'] }));
  expect(some).toContain('4 cards not in the binder "Trade" (3 different).');
  expect(some).toContain('- 1x Goblin Guide (have 3 of 4): $1.00');
  expect(some).toContain('To finish the deck: $9.00');
  expect(textOf(await callTool(token, 'deck_missing_cards', { deck: 'Krenko Goblins' }))).toContain('Krenko Goblins: every card is in your binders.');
  expect(failed(await callTool(token, 'deck_missing_cards', { deck: 'Krenko Goblins', binders: ['Nope'] }))).toBe(true);
  // Another account sees nothing of this deck
  const stranger = await chatToken(await makeUser());
  expect(failed(await callTool(stranger, 'deck_missing_cards', { deck: 'Krenko Goblins' }))).toBe(true);
  expect(failed(await callTool(stranger, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }] }))).toBe(true);
}));

test('a card that can\'t be looked up right now changes nothing', async () => {
  const { auth, deck, token } = await setUp();
  const before = await deckCards(auth, deck._id);
  chatCards.use(async () => { throw new Error('Scryfall is unreachable'); });
  const out = await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  expect(failed(out)).toBe(true);
  expect(textOf(out)).toContain("couldn't be looked up just now");
  expect(await deckCards(auth, deck._id)).toEqual(before);
});

// The server may be updated before its new tables are built (the migration is run by hand). Looking must keep working.
test('before the new tables exist, the look-only tools still work and everything reads as off', async () => {
  const { token } = await setUp({ open: false });
  const { rawPool } = await import('../../db/client.js');
  await rawPool().query('alter table chat_access rename to chat_access_later; alter table deck_chat rename to deck_chat_later');
  try {
    expect(textOf(await callTool(token, 'list_decks'))).toContain('Deck editing is off');
    expect(textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins' }))).toContain('This deck is look only');
    const add = await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Shock' }] });
    expect(failed(add)).toBe(true);
    expect(textOf(add)).toContain('Deck editing is switched off');
  } finally {
    await rawPool().query('alter table chat_access_later rename to chat_access; alter table deck_chat_later rename to deck_chat');
  }
});

/* ---------- basic lands, changing the rules, and cards that no longer fit ---------- */

test('basic lands are free under a card rule, unless the person says they count', async () => {
  const { auth, token } = await setUp();
  chatCards.use(async (name) => [...PRINTS, print(9, 'Mountain', { type_line: 'Basic Land \u2014 Mountain', mana_cost: '', colors: [] })]
    .find((one) => plainName(one.name) === plainName(name)) ?? null);
  await makeBinder(auth, 'TMNT', [[8, 1]]);
  const saved = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', binders: ['tmnt'] }));
  expect(saved).toContain("Basic lands don't count");
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Mountain', count: 30 }] }))).toContain('Added: 30x Mountain.');
  const counted = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', basic_lands_free: false }));
  expect(counted).toContain('- Mountain: not there');
  expect(textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Mountain' }] }))).toContain('not in the chosen binder');
});

test('a new rule lists the cards that break it, takes none out, can be loosened from chat, and can be undone', async () => {
  const { auth, deck, token } = await setUp();
  const start = await deckCards(auth, deck._id);
  await makeBinder(auth, 'TMNT', [[1, 2]]);
  await makeBinder(auth, 'Trade', [[2, 1]]);
  const tight = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', binders: ['TMNT'], budget: 100 }));
  expect(tight).toContain('- Goblin Guide: the deck has 4, only 2 there');
  expect(tight).toContain('- Sol Ring: not there');
  expect(await deckCards(auth, deck._id)).toEqual(start);
  // Loosening is allowed when the person asks
  const loose = textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', binders: ['TMNT', 'Trade'], budget: 150 }));
  expect(loose).toContain('only cards in "TMNT", "Trade"');
  expect(loose).not.toContain('- Sol Ring:');
  // The same again: nothing changes and nothing is listed
  expect(textOf(await callTool(token, 'set_deck_rules', { deck: 'Krenko Goblins', budget: 150 }))).toContain('Nothing was changed');
  let state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  expect(state.changes.map((one) => one.summary)).toEqual([
    'Changed the rules: cards from TMNT to TMNT + Trade; budget from $100.00 to $150.00',
    'Changed the rules: cards from any card to TMNT; budget from none to $100.00',
  ]);
  // A card change made in the app since is kept, because undoing a rule change touches only the rules
  await request(app).put(`/decks/${deck._id}/cards`).set('Authorization', auth).send({ cards: [] });
  const back = await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: state.changes[0].id });
  expect(back.body.rules).toMatchObject({ pool: 'binders', budget: 100 });
  expect(await deckCards(auth, deck._id)).toEqual([]);
  state = back.body;
  const first = await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: state.changes[0].id });
  expect(first.body).toMatchObject({ rules: { pool: 'any', budget: null }, changes: [] });
});

test('a banned card and a card never printed on paper are refused, and the others are added', async () => {
  const user = await makeUser();
  const token = await chatToken(user);
  await request(app).put('/chat-access').set('Authorization', bearer(user)).send({ deckEditing: true, newDecks: true });
  await callTool(token, 'create_deck', { name: 'Legal Only' });
  chatCards.use(async (name) => ({
    'Goblin Guide': PRINTS[0],
    'Black Lotus': print(20, 'Black Lotus', { legalities: { commander: 'banned' } }),
    'Online Only': print(21, 'Online Only', { noPaper: true }),
  })[name] ?? null);
  const answer = textOf(await callTool(token, 'add_deck_cards', { deck: 'Legal Only', cards: [{ name: 'Black Lotus' }, { name: 'Online Only' }, { name: 'Goblin Guide' }] }));
  expect(answer).toContain('Added: Goblin Guide.');
  expect(answer).toContain('Black Lotus: is banned in commander');
  expect(answer).toContain('Online Only: was never printed on paper');
});

test('commander colors and the one-copy rule are kept, and get_deck says what is wrong in plain words', async () => {
  const { token } = await setUp();
  chatCards.use(async (name) => ({
    'Krenko, Mob Boss': { ...PRINTS[3], color_identity: ['R'] },
    Counterspell: print(30, 'Counterspell', { color_identity: ['U'] }),
    'Goblin Guide': PRINTS[0],
  })[name] ?? null);
  const answer = textOf(await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Counterspell' }, { name: 'Goblin Guide' }] }));
  expect(answer).toContain('Counterspell: has blue in it, and Krenko, Mob Boss only allows red');
  expect(answer).toContain('Goblin Guide: a commander deck may have only one copy of a card, and it already has 4');
  const shown = textOf(await callTool(token, 'get_deck', { deck: 'Krenko Goblins' }));
  expect(shown).toContain('A commander deck has exactly 100 cards, commander included: this one needs');
  expect(shown).toContain('- Goblin Guide: a commander deck may have only one copy');
});

test('a card that may not be a commander is refused, and nothing changes', async () => {
  const { auth, deck, token } = await setUp();
  chatCards.use(async (name) => (name === 'Sol Ring' ? { ...PRINTS[1], cannotCommand: true } : null));
  const answer = textOf(await callTool(token, 'set_deck_commander', { deck: 'Krenko Goblins', card: 'Sol Ring' }));
  expect(answer).toContain("Sol Ring can't go there: a commander has to be a legendary creature");
  expect(inZone(await deckCards(auth, deck._id), 'command')).toEqual(['1x Krenko, Mob Boss']);
});
