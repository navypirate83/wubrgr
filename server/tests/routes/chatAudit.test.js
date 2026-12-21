/* =====================================================================
   TESTS: THE CHAT DOOR'S ACTIVITY LOG
   The promises:
   - Every request at the chat door leaves one line: a look, a change, a refusal
     (even for an ability that does not exist), and the person's undo.
   - A change that lands has exactly one line, and a refused one has no "changed" line.
   - Undo adds its own line and never removes the earlier ones (the undo history
     is separate and still only keeps a few).
   - Deleting a deck keeps its lines (the name is copied in); deleting the account
     removes them; one account never sees another's.
   - Lines older than a year go the next time a line is written for that account.
   - The Admin page's Chat activity list (GET /admin/chat-activity) shows only the signed-in
     admin's OWN lines, newest first, a page at a time, and turns everyone else away.
   Card names are looked up in a pretend list, as in the chat deck editing tests.
   ===================================================================== */

import { createHash } from 'node:crypto';
import request from 'supertest';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer, aCard, TEST_PASSWORD } from '../helpers/users.js';
import { chatCards } from '../../utils/chatCards.js';
import { plainName } from '../../utils/localCombos.js';
import { db } from '../../db/client.js';
import { chatAuditLog } from '../../db/schema.js';
import { listAudit } from '../../db/chatAudit.js';

beforeAll(connectTestDb);
afterEach(async () => { chatCards.clear(); await clearTestDb(); });
afterAll(disconnectTestDb);

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'q'.repeat(60);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const AI_HEADERS = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' };

// Pretend cards (a card that may be repeated, a banned one, and the commander)
const uuid = (n) => `${String(n).padStart(8, '0')}-0000-0000-0000-000000000000`;
const print = (n, name, more = {}) => ({
  id: uuid(n), name, set: 'tst', set_name: 'Test Set', collector_number: String(n), rarity: 'rare', mana_cost: '{1}{R}', cmc: 2, colors: ['R'], color_identity: ['R'],
  type_line: 'Creature — Goblin', released_at: '2026-01-01', image_uris: { normal: `https://cards.scryfall.io/normal/front/0/0/${uuid(n)}.jpg` }, ...more,
});
const PRINTS = [
  print(1, 'Goblin Guide', { oracle_text: 'A deck can have any number of cards named Goblin Guide.' }),
  print(4, 'Krenko, Mob Boss', { type_line: 'Legendary Creature — Goblin Warrior' }),
  print(8, 'Lightning Bolt', { oracle_text: 'A deck can have any number of cards named Lightning Bolt.' }),
  print(9, 'Mana Crypt', { type_line: 'Artifact', colors: [], color_identity: [], legalities: { commander: 'banned' } }),
];
const pretend = async (name) => PRINTS.find((one) => plainName(one.name) === plainName(name)) ?? null;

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

// A person with a Commander deck "Krenko Goblins" and a chat connection ("open" switches editing on)
async function setUp({ open = true } = {}) {
  chatCards.use(pretend);
  const user = await makeUser();
  const auth = bearer(user);
  const deck = (await request(app).post('/decks').set('Authorization', auth).send({ name: 'Krenko Goblins', format: 'commander' })).body;
  const { page, pocket, ...krenko } = aCard(1, 1, { name: 'Krenko, Mob Boss', set: 'tst', number: '4', zone: 'command', slot: 0, count: 1, image: PRINTS[1].image_uris.normal, manaCost: '{1}{R}', typeLine: 'Creature' });
  await request(app).put(`/decks/${deck._id}/cards`).set('Authorization', auth).send({ cards: [krenko] });
  if (open) {
    await request(app).put('/chat-access').set('Authorization', auth).send({ deckEditing: true });
    await request(app).put(`/chat-access/decks/${deck._id}`).set('Authorization', auth).send({ editable: true });
  }
  return { user, auth, deck, token: await chatToken(user) };
}

// The account's lines, oldest first, as [ability, result, deck, who] so a test can compare them in one go
const lineSummary = async (user) => (await listAudit(String(user._id))).reverse().map((row) => [row.ability, row.result, row.deckName, row.madeBy]);

test('a look-only request leaves a "looked" line with the ability and who asked', async () => {
  const { user, token } = await setUp({ open: false });
  expect((await callTool(token, 'list_decks')).body.result.isError).toBeUndefined();
  const lines = await listAudit(String(user._id));
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ ability: 'list_decks', result: 'looked', madeBy: 'Claude', what: 'List my decks' });
});

test('a change that lands has exactly one line, with the deck it touched and what happened', async () => {
  const { user, token } = await setUp();
  await callTool(token, 'add_deck_cards', { deck: 'krenko goblins', cards: [{ name: 'Lightning Bolt' }] });
  const lines = await listAudit(String(user._id));
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ ability: 'add_deck_cards', result: 'changed', deckName: 'Krenko Goblins', madeBy: 'Claude', what: 'Added 1 card' });
});

test('a refused request leaves a "refused" line and no "changed" line, and the deck is untouched', async () => {
  const { user, auth, deck, token } = await setUp({ open: false });
  const before = (await request(app).get(`/decks/${deck._id}/cards`).set('Authorization', auth)).body.length;
  const out = await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  expect(out.body.result.isError).toBe(true);
  expect(await lineSummary(user)).toEqual([['add_deck_cards', 'refused', 'Krenko Goblins', 'Claude']]);
  expect((await listAudit(String(user._id)))[0].what).toContain('Deck editing is switched off');
  expect((await request(app).get(`/decks/${deck._id}/cards`).set('Authorization', auth)).body.length).toBe(before);
});

test('when every card is refused, the line says refused, not changed', async () => {
  const { user, token } = await setUp();
  await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Mana Crypt' }] });
  const lines = await listAudit(String(user._id));
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ ability: 'add_deck_cards', result: 'refused' });
  expect(lines[0].what).toContain('Not added');
});

test('an ability that does not exist leaves a "refused" line', async () => {
  const { user, token } = await setUp();
  const out = await callTool(token, 'delete_deck', { deck: 'Krenko Goblins' });
  expect(JSON.stringify(out.body)).toContain('not found');
  const lines = await listAudit(String(user._id));
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ ability: 'delete_deck', result: 'refused', what: 'No such ability exists.', madeBy: 'Claude' });
});

test('undo adds its own line, and no earlier line is removed', async () => {
  const { user, auth, deck, token } = await setUp();
  await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  await callTool(token, 'set_deck_bracket', { deck: 'Krenko Goblins', bracket: 3 });
  const state = (await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0];
  // Undo both (the oldest one, which takes the later one with it)
  const oldest = state.changes[state.changes.length - 1];
  expect((await request(app).post(`/chat-access/decks/${deck._id}/undo`).set('Authorization', auth).send({ change: oldest.id })).status).toBe(200);
  // The undo history is empty now, but the activity log still has both changes, then the undo
  expect((await request(app).get('/chat-access').set('Authorization', auth)).body.decks[0].changes).toEqual([]);
  expect(await lineSummary(user)).toEqual([
    ['add_deck_cards', 'changed', 'Krenko Goblins', 'Claude'],
    ['set_deck_bracket', 'changed', 'Krenko Goblins', 'Claude'],
    ['undo', 'undone', 'Krenko Goblins', 'you, in the app'],
  ]);
});

test('deleting a deck keeps its lines, and deleting the account removes them', async () => {
  const { user, auth, deck, token } = await setUp();
  await callTool(token, 'add_deck_cards', { deck: 'Krenko Goblins', cards: [{ name: 'Lightning Bolt' }] });
  expect((await request(app).delete(`/decks/${deck._id}`).set('Authorization', auth)).status).toBe(204);
  const kept = await listAudit(String(user._id));
  expect(kept).toHaveLength(1);
  expect(kept[0].deckName).toBe('Krenko Goblins');
  expect((await request(app).delete('/auth/account').set('Authorization', auth).send({ password: TEST_PASSWORD })).status).toBeLessThan(300);
  expect(await listAudit(String(user._id))).toEqual([]);
});

test("one account never sees another's lines", async () => {
  const mine = await setUp({ open: false });
  const theirs = await setUp({ open: false });
  await callTool(mine.token, 'list_decks');
  expect(await listAudit(String(theirs.user._id))).toEqual([]);
  expect(await listAudit(String(mine.user._id))).toHaveLength(1);
});

test('a line older than a year is deleted when the next line is written, and a newer one is kept', async () => {
  const { user, token } = await setUp({ open: false });
  const owner = String(user._id);
  const day = 24 * 60 * 60 * 1000;
  await db().insert(chatAuditLog).values([
    { owner, ability: 'list_decks', what: 'too old', result: 'looked', createdAt: new Date(Date.now() - 366 * day) },
    { owner, ability: 'list_decks', what: 'still kept', result: 'looked', createdAt: new Date(Date.now() - 364 * day) },
  ]);
  await callTool(token, 'list_decks');
  const what = (await listAudit(owner)).map((row) => row.what);
  expect(what).toContain('still kept');
  expect(what).not.toContain('too old');
  expect(what).toHaveLength(2);
});

// ---- The Admin page's Chat activity list ----
const adminGet = (user, url) => request(app).get(url).set('Authorization', bearer(user));

test("the admin's Chat activity list shows only their own lines, newest first, and says whether there are older ones", async () => {
  const admin = await makeUser({ roles: ['admin'] });
  const other = await makeUser();
  const owner = String(admin._id);
  const minute = 60 * 1000;
  await db().insert(chatAuditLog).values([
    { owner, ability: 'list_decks', what: 'oldest', result: 'looked', madeBy: 'Claude', createdAt: new Date(Date.now() - 3 * minute) },
    { owner, ability: 'add_deck_cards', deckName: 'Krenko Goblins', what: 'middle', result: 'changed', madeBy: 'Claude', createdAt: new Date(Date.now() - 2 * minute) },
    { owner, ability: 'undo', what: 'newest', result: 'undone', madeBy: 'you, in the app', createdAt: new Date(Date.now() - 1 * minute) },
    { owner: String(other._id), ability: 'list_decks', what: "someone else's", result: 'looked', madeBy: 'Claude' },
  ]);
  const all = await adminGet(admin, '/admin/chat-activity');
  expect(all.status).toBe(200);
  expect(all.body.lines.map((l) => l.what)).toEqual(['newest', 'middle', 'oldest']);
  expect(all.body.more).toBe(false);
  expect(all.body.lines[1]).toMatchObject({ ability: 'add_deck_cards', deckName: 'Krenko Goblins', result: 'changed', madeBy: 'Claude' });
  expect(typeof all.body.lines[0].at).toBe('string');
  const first = await adminGet(admin, '/admin/chat-activity?limit=2');
  expect(first.body.lines.map((l) => l.what)).toEqual(['newest', 'middle']);
  expect(first.body.more).toBe(true);
  const rest = await adminGet(admin, '/admin/chat-activity?limit=2&offset=2');
  expect(rest.body.lines.map((l) => l.what)).toEqual(['oldest']);
  expect(rest.body.more).toBe(false);
});

test("the Chat activity list turns away accounts without the Admin right and refuses a bad page size", async () => {
  const admin = await makeUser({ roles: ['admin'] });
  expect((await adminGet(await makeUser(), '/admin/chat-activity')).status).toBe(403);
  expect((await adminGet(await makeUser({ roles: ['prism'] }), '/admin/chat-activity')).status).toBe(403);
  expect((await request(app).get('/admin/chat-activity')).status).toBe(401);
  expect((await adminGet(admin, '/admin/chat-activity?limit=0')).status).toBe(400);
  expect((await adminGet(admin, '/admin/chat-activity?limit=101')).status).toBe(400);
  expect((await adminGet(admin, '/admin/chat-activity?offset=-1')).status).toBe(400);
});
