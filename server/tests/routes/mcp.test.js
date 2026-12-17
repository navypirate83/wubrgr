/* =====================================================================
   TESTS: THE CHAT DOOR (/mcp)
   The promises: it needs a chat token (the app's own login token and no token
   are both refused, with the pointer a chat assistant needs); its tools are
   marked honestly as look-only or changing (the changing ones are tested in
   chatDeckEdit.test.js); each tool shows only the account that allowed the
   connection; a deck can be asked for by name or by id; and a connection that
   is cut off stops working at once.
   ===================================================================== */

import { createHash } from 'node:crypto';
import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer, aCard } from '../helpers/users.js';
import { localCombos } from '../../utils/localCombos.js';
import { priceFiles } from '../../utils/priceFiles.js';
import { gameChangerList } from '../../utils/gameChangers.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'q'.repeat(60);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const AI_HEADERS = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' };

// A person with two decks (the second has the same name in other capitals, to test matching)
async function personWithDecks() {
  const user = await makeUser();
  const auth = bearer(user);
  const make = async (name, format, cards) => {
    const deck = (await request(app).post('/decks').set('Authorization', auth).send({ name, format })).body;
    const dc = (cardName, extra = {}) => {
      const { page, pocket, ...rest } = aCard(1, 1, { name: cardName, manaCost: '{1}{R}', typeLine: 'Creature', ...extra });
      return rest;
    };
    await request(app).put(`/decks/${deck._id}/cards`).set('Authorization', auth).send({ cards: cards.map(([n, extra]) => dc(n, extra)) });
    return deck;
  };
  const krenko = await make('Krenko Goblins', 'commander', [
    ['Krenko, Mob Boss', { zone: 'command', count: 1 }],
    ['Goblin Guide', { count: 4 }],
    ['Sol Ring', { count: 1, manaCost: '{1}', typeLine: 'Artifact', extra: { 'Purchase price': '99.00' } }],
    ['Shock', { zone: 'side', count: 2 }],
    ['Maybe Card', { zone: 'maybe', count: 1 }],
  ]);
  await make('Standard Burn', 'standard', [['Lightning Strike', { count: 4 }]]);
  return { user, auth, krenko };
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

// Ask the door something (a JSON-RPC message) with a chat token
function ask(token, method, params = {}, id = 1) {
  return request(app).post('/mcp').set(AI_HEADERS).set('Authorization', `Bearer ${token}`).send({ jsonrpc: '2.0', id, method, params });
}
const callTool = (token, name, args = {}) => ask(token, 'tools/call', { name, arguments: args });
const textOf = (res) => res.body.result.content.map((part) => part.text).join('\n');

test('the door refuses visitors, the app\'s own login token and made-up tokens, and points to the sign-in', async () => {
  const { user } = await personWithDecks();
  const none = await request(app).post('/mcp').set(AI_HEADERS).send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  expect(none.status).toBe(401);
  expect(none.headers['www-authenticate']).toContain('resource_metadata=');
  const own = await request(app).post('/mcp').set(AI_HEADERS).set('Authorization', bearer(user)).send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  expect(own.status).toBe(401);
  expect((await ask('wat_made_up', 'tools/list')).status).toBe(401);
});

// The tools that can change a deck (they do nothing until the person switches editing on: see chatDeckEdit.test.js)
const CHANGING = ['add_deck_cards', 'create_deck', 'move_deck_cards', 'remove_deck_cards', 'set_deck_bracket', 'set_deck_commander', 'set_deck_rules'];

test('it connects, says what it is, and marks each tool as look-only or changing (none that deletes)', async () => {
  const { user } = await personWithDecks();
  const token = await chatToken(user);
  const hello = await ask(token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  expect(hello.status).toBe(200);
  expect(hello.body.result.serverInfo.name).toBe('wubrgr');
  const tools = await ask(token, 'tools/list');
  const names = tools.body.result.tools.map((tool) => tool.name).sort();
  expect(names).toEqual([...CHANGING, 'check_deck_bracket', 'collection_value', 'deck_missing_cards', 'find_deck_combos', 'get_deck', 'list_decks', 'read_help', 'search_collection'].sort());
  for (const tool of tools.body.result.tools) {
    expect(tool.annotations).toMatchObject({ readOnlyHint: !CHANGING.includes(tool.name), destructiveHint: false });
  }
  // Nothing that deletes, renames or flips a switch
  expect(names.filter((name) => /delete|rename|switch|access|enable/.test(name))).toEqual([]);
});

test('list_decks shows the account\'s decks with format and card counts', async () => {
  const { user } = await personWithDecks();
  const out = textOf(await callTool(await chatToken(user), 'list_decks'));
  expect(out).toContain('2 decks:');
  expect(out).toContain('- Krenko Goblins (commander): 5 cards');
  expect(out).toContain('- Standard Burn (standard): 1 cards');
});

test('get_deck shows a deck by name or id, grouped by zone, with nothing private', async () => {
  const { user, krenko } = await personWithDecks();
  const token = await chatToken(user);
  const byName = textOf(await callTool(token, 'get_deck', { deck: 'krenko goblins' }));
  expect(byName).toContain('Krenko Goblins (commander): 9 cards');
  expect(byName).toContain('Commander (1):\n1x Krenko, Mob Boss {1}{R} - Creature');
  expect(byName).toContain('Main deck (5):');
  expect(byName).toContain('4x Goblin Guide');
  expect(byName).toContain('Sideboard (2):\n2x Shock');
  expect(byName).toContain('Maybe board (1):');
  // The notes (what the card cost) and picture addresses never leave
  expect(byName).not.toContain('99.00');
  expect(byName).not.toContain('http');
  // By id, and by part of the name when only one deck fits
  expect(textOf(await callTool(token, 'get_deck', { deck: krenko._id }))).toContain('Krenko Goblins');
  expect(textOf(await callTool(token, 'get_deck', { deck: 'burn' }))).toContain('4x Lightning Strike');
});

test('get_deck says what went wrong in words when no deck fits', async () => {
  const { user } = await personWithDecks();
  const token = await chatToken(user);
  const missing = await callTool(token, 'get_deck', { deck: 'Nothing like this' });
  expect(missing.body.result.isError).toBe(true);
  expect(textOf(missing)).toContain('No deck called "Nothing like this"');
  // A missing argument is refused by the tool's own rules
  const bad = await callTool(token, 'get_deck', {});
  expect(bad.body.error ?? bad.body.result.isError).toBeTruthy();
  // There is no tool that writes
  const unknown = await callTool(token, 'delete_deck', { deck: 'Krenko Goblins' });
  expect(unknown.body.error ?? unknown.body.result.isError).toBeTruthy();
});

test('each account sees only its own decks', async () => {
  const { user, krenko } = await personWithDecks();
  const other = await makeUser();
  const otherToken = await chatToken(other);
  expect(textOf(await callTool(otherToken, 'list_decks'))).toContain('no decks');
  // Even the exact id of someone else's deck finds nothing
  const stolen = await callTool(otherToken, 'get_deck', { deck: krenko._id });
  expect(stolen.body.result.isError).toBe(true);
  expect(textOf(stolen)).not.toContain('Krenko');
  expect(textOf(await callTool(await chatToken(user), 'list_decks'))).toContain('Krenko Goblins');
});

test('only POST is used, and cutting the connection off closes the door at once', async () => {
  const { user, auth } = await personWithDecks();
  const token = await chatToken(user);
  const get = await request(app).get('/mcp').set('Authorization', `Bearer ${token}`);
  expect(get.status).toBe(405);
  expect(get.headers.allow).toBe('POST');
  const connection = (await request(app).get('/oauth/connections').set('Authorization', auth)).body[0];
  expect((await request(app).delete(`/oauth/connections/${connection.id}`).set('Authorization', auth)).status).toBe(204);
  expect((await ask(token, 'tools/list')).status).toBe(401);
});

// The combo tool: it looks only in the local list and always credits Commander Spellbook
test('find_deck_combos says the list has not loaded when it has not, never asking anyone else', async () => {
  const { user } = await personWithDecks();
  const out = await callTool(await chatToken(user), 'find_deck_combos', { deck: 'Krenko Goblins' });
  expect(out.body.result.isError).toBe(true);
  expect(textOf(out)).toContain("hasn't loaded");
});

test('find_deck_combos lists a Commander deck\'s combos from the local list, with credit and links', async () => {
  const { user } = await personWithDecks();
  const token = await chatToken(user);
  // A pair of cards in Krenko's main deck + commander, and one that is only in the sideboard (must not count)
  localCombos.use({
    source: 'Commander Spellbook', link: 'https://commanderspellbook.com/', madeAt: '2026-12-17T04:00:00.000Z', sourceTimestamp: 't', sourceVersion: 'v', count: 3,
    combos: [
      { id: '1-2', cards: ['Goblin Guide', 'Sol Ring'], produces: ['Infinite goblins'], popularity: 7 },
      { id: '3-4', cards: ['Krenko, Mob Boss', 'Sol Ring'], produces: [], popularity: 9, commander: ['Krenko, Mob Boss'] },
      { id: '5-6', cards: ['Goblin Guide', 'Shock'], produces: ['Sideboard only'], popularity: 5 },
    ],
  });
  const out = textOf(await callTool(token, 'find_deck_combos', { deck: 'Krenko Goblins' }));
  expect(out).toContain('Krenko Goblins: 2 two-card combos found, so this deck is Bracket 4 or higher.');
  // Most popular first; the commander-required one counts because Krenko is the commander
  expect(out.indexOf('Krenko, Mob Boss + Sol Ring')).toBeLessThan(out.indexOf('Goblin Guide + Sol Ring: Infinite goblins'));
  expect(out).toContain('https://commanderspellbook.com/combo/1-2/');
  expect(out).not.toContain('Sideboard only');
  expect(out).toContain('Combos come from Commander Spellbook (https://commanderspellbook.com/), list made 2026-12-17');
  // A deck with none says so, and a deck that is not Commander is told the check is for Commander
  localCombos.use({ source: 's', link: 'l', madeAt: '2026-12-17T04:00:00.000Z', count: 1, combos: [{ id: '9-9', cards: ['Nothing A', 'Nothing B'], produces: [], popularity: 1 }] });
  expect(textOf(await callTool(token, 'find_deck_combos', { deck: 'Krenko Goblins' }))).toContain('no two-card combos found');
  const standard = await callTool(token, 'find_deck_combos', { deck: 'Standard Burn' });
  expect(standard.body.result.isError).toBe(true);
  expect(textOf(standard)).toContain('for Commander decks');
});

// Searching every card the account has, saying where each copy is
test('search_collection finds cards across binders, lists and decks and says where, with nothing private', async () => {
  const { user, auth } = await personWithDecks();
  const binder = (await request(app).post('/binders').set('Authorization', auth).send({ name: 'Staples' })).body;
  const card = aCard(1, 1, { name: 'Sol Ring', set: 'cmm', number: '400', count: 2, foil: true, extra: { Colors: 'C', Type: 'Artifact', Rarity: 'uncommon', 'Mana cost': '{1}', 'Purchase price': '99.00' } });
  const plain = aCard(1, 2, { name: 'Mystery Card' });
  expect((await request(app).put(`/binders/${binder._id}/cards`).set('Authorization', auth).send({ cards: [card, plain] })).status).toBe(200);
  const token = await chatToken(user);

  const ring = textOf(await callTool(token, 'search_collection', { name: 'sol ring' }));
  expect(ring).toContain('2 in binder "Staples" (2 foil)');
  expect(ring).toContain('1 in deck "Krenko Goblins"');
  expect(ring).not.toContain('99.00');
  expect(ring).not.toContain('http');
  // Only binders
  expect(textOf(await callTool(token, 'search_collection', { name: 'sol', kind: 'binder' }))).not.toContain('deck "');
  // Color and type filters; a card without saved details is left out and counted
  const colorless = textOf(await callTool(token, 'search_collection', { colors: 'colorless', kind: 'binder' }));
  expect(colorless).toContain('Sol Ring');
  expect(colorless).not.toContain('Mystery Card');
  expect(colorless).toContain('1 card could not be checked');
  expect(textOf(await callTool(token, 'search_collection', { type: 'artifact', where: 'stap' }))).toContain('Sol Ring');
  const odd = await callTool(token, 'search_collection', { colors: 'purple' });
  expect(odd.body.result.isError).toBe(true);
  expect(textOf(await callTool(token, 'search_collection', { name: 'zzz' }))).toContain('No cards found');
});

test('search_collection shows only the asking account\'s cards', async () => {
  await personWithDecks();
  const other = await makeUser();
  const out = textOf(await callTool(await chatToken(other), 'search_collection', { name: 'goblin' }));
  expect(out).toContain('no cards in this account');
  expect(out).not.toContain('Krenko');
});

// What the cards are worth, from pretend price files (no real website is asked)
test('collection_value adds up binder cards at the person\'s price choice, and only theirs', async () => {
  const { user, auth } = await personWithDecks();
  const binder = (await request(app).post('/binders').set('Authorization', auth).send({ name: 'Staples' })).body;
  const id = '00566375-e976-4e96-b751-cf0430452c9c';
  const card = aCard(1, 1, { name: 'Sol Ring', set: 'cmm', number: '400', count: 3, image: `https://cards.scryfall.io/normal/front/0/0/${id}.jpg` });
  expect((await request(app).put(`/binders/${binder._id}/cards`).set('Authorization', auth).send({ cards: [card] })).status).toBe(200);
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).endsWith('info.json') ? { built: '2026-12-17T06:00:00Z' } : { [id]: { n: [2.5, 3, 2, 4, 1, 2, 1, 2, 9] } }) });
  priceFiles.clear();
  try {
    const token = await chatToken(user);
    const out = textOf(await callTool(token, 'collection_value'));
    expect(out).toContain('$7.50 for 3 cards in your binders (TCGplayer Market prices from 2026-12-17).');
    expect(out).toContain('Sol Ring (CMM #400): $2.50, 3 copies in "Staples"');
    expect(textOf(await callTool(token, 'collection_value', { where: 'nothing' }))).toContain('no cards in a binder matching');
    const other = await makeUser();
    expect(textOf(await callTool(await chatToken(other), 'collection_value'))).toContain('no cards in your binders');
  } finally {
    globalThis.fetch = real;
    priceFiles.clear();
  }
});

// The bracket check, with a pretend Game Changers list and combo list
test('check_deck_bracket raises the chosen bracket for Game Changers and combos, and says why', async () => {
  const { user } = await personWithDecks();
  gameChangerList.use(['Goblin Guide', 'Shock']);
  localCombos.use({ source: 's', link: 'l', madeAt: '2026-12-17T04:00:00.000Z', count: 1, combos: [{ id: '1-2', cards: ['Goblin Guide', 'Sol Ring'], produces: [], popularity: 1 }] });
  const token = await chatToken(user);
  const out = textOf(await callTool(token, 'check_deck_bracket', { deck: 'Krenko Goblins' }));
  expect(out).toContain('Krenko Goblins: Bracket 4 (High-Power).');
  expect(out).toContain('Chosen in the app: not rated.');
  // Shock is only in the sideboard, so it is not counted; Goblin Guide's four copies are
  expect(out).toContain('4 Game Changers: 4x Goblin Guide');
  expect(out).not.toContain('Shock');
  expect(out).toContain('1 two-card combo');
  expect(out).toContain('Commander Spellbook');
  const standard = await callTool(token, 'check_deck_bracket', { deck: 'Standard Burn' });
  expect(standard.body.result.isError).toBe(true);
  expect(textOf(standard)).toContain('Only Commander decks');
  gameChangerList.clear();
});

// The Help, from the same words the app shows
test('read_help gives the chat Help pages', async () => {
  const token = await chatToken(await makeUser());
  const all = textOf(await callTool(token, 'read_help'));
  for (const title of ['Connect Claude', 'What you can ask', "What it can and can't see", 'Disconnect and fix problems']) expect(all).toContain(title);
  const one = textOf(await callTool(token, 'read_help', { page: 'privacy' }));
  expect(one).toContain('Nothing is sent until you press Allow');
  expect(one).not.toContain('Connect Claude');
});
