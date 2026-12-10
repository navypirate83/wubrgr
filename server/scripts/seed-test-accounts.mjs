/* =====================================================================
   THE TEST ACCOUNTS (run:  node scripts/seed-test-accounts.mjs)
   Makes a few fixed accounts on the DEVELOPMENT database, so testing never
   has to use a real account (or make and delete throwaway ones):

     test-admin    every right (admin, trainer, prism, aiscan)
     test-user     no special rights, with two small Commander decks to try
                   the Check button on
     test-trainer  the trainer right only
     test-prism    the prism right only

   Safe to run again: an account that exists keeps its place, gets its rights
   and its password set again, and a deck that exists is left alone.
   The passwords are made up once and kept in  server/.env.test-accounts
   (a file git ignores: it is never saved to GitHub). They are never printed.

   The script REFUSES to run unless this is the development database: it
   stops if APP_ENV is not "dev" or if the database address is the live one.
   The sample decks' cards are looked up on Scryfall, so they have their real
   printings, pictures and color identities.
   ===================================================================== */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { connectPgOrExit, closePg } from '../db/client.js';
import { createUser, findUserByLogin, setPassword, setRoles } from '../db/accounts.js';
import { createContainer, insertCards, listContainers } from '../db/collections.js';
import { validateDeckCard } from '../utils/validate.js';

/* ---------- 1. Never run on the live database ---------- */

// The server part of an address (the pooled and plain addresses of one database differ only by "-pooler")
const host = (address) => { try { return new URL(address).hostname.replace('-pooler', ''); } catch { return ''; } };
if (process.env.APP_ENV !== 'dev' || host(process.env.DATABASE_URL) === host(process.env.LIVE_DATABASE_URL_UNPOOLED)) {
  console.error('Refusing to run: this is not the development database (APP_ENV must be "dev" and the address must not be the live one).');
  process.exit(1);
}

/* ---------- 2. The accounts ---------- */

const ACCOUNTS = [
  { username: 'test-admin', name: 'Test Admin', roles: ['admin', 'trainer', 'prism', 'aiscan'] },
  { username: 'test-user', name: 'Test User', roles: [] },
  { username: 'test-trainer', name: 'Test Trainer', roles: ['trainer'] },
  { username: 'test-prism', name: 'Test Prism', roles: ['prism'] },
];

// Where the passwords are kept (next to the server's .env, which git also ignores)
const PASSWORD_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.test-accounts');

// Read the saved passwords: one "username=password" line each
function readPasswords() {
  const found = {};
  if (!fs.existsSync(PASSWORD_FILE)) return found;
  for (const line of fs.readFileSync(PASSWORD_FILE, 'utf8').split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at > 0 && !line.startsWith('#')) found[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return found;
}

// A long random password (letters and numbers, plus a dash so it always has more than letters)
const newPassword = () => `${crypto.randomBytes(15).toString('base64url')}-9`;

/* ---------- 3. The sample decks (for test-user) ---------- */

// Lara Croft's colors are green, blue and red. Doom Blade (black) and Swords to Plowshares (white) are outside them,
// so the first deck should show a red X on the Check button and the second a green check mark.
const COMMANDER = 'Lara Croft, Tomb Raider';
const GOOD_CARDS = ['Sol Ring', 'Command Tower', 'Cultivate', 'Counterspell', 'Lightning Bolt'];
const BAD_CARDS = ['Doom Blade', 'Swords to Plowshares'];

// Look one card up on Scryfall (by its exact name) and keep what a deck card needs
async function lookUp(name) {
  const answer = await fetch(`https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}`, {
    headers: { 'User-Agent': 'WUBRGr-dev-seed/1.0', Accept: 'application/json' },
  });
  if (!answer.ok) throw new Error(`Scryfall did not find "${name}" (${answer.status})`);
  const card = await answer.json();
  // (A short pause between lookups, to be polite to Scryfall)
  await new Promise((resolve) => setTimeout(resolve, 120));
  return card;
}

// A Scryfall card as a deck card, with the same saved details the app writes
function deckCard(card, extraFields = {}) {
  const letters = [...(card.color_identity ?? [])].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b)).join('');
  const colors = [...(card.colors ?? [])].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b)).join('');
  return {
    name: card.name,
    set: card.set,
    number: card.collector_number,
    face: 0,
    image: card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal,
    added: new Date().toISOString(),
    manaCost: card.mana_cost ?? '',
    typeLine: card.type_line ?? '',
    extra: {
      Colors: colors || 'C',
      'Color identity': letters || 'C',
      'Mana cost': card.mana_cost || 'none',
      'Mana value': String(card.cmc ?? 0),
      Rarity: card.rarity ?? '',
      Type: (card.type_line ?? '').slice(0, 190),
      Released: card.released_at ?? '',
      'Set name': card.set_name ?? '',
      ...extraFields,
    },
  };
}

// Make one deck for an owner, unless the owner already has a deck of that name
async function makeDeck(owner, existingNames, name, cards, commander) {
  if (existingNames.has(name.toLowerCase())) { console.log(`  deck "${name}": already there`); return; }
  const rows = [
    { ...deckCard(commander, { Pairing: '[]' }), zone: 'command', slot: 0 },
    ...cards.map((card) => deckCard(card)),
  ].map((card, position) => {
    const checked = validateDeckCard(card);
    if (checked.error) throw new Error(`${card.name}: ${checked.error}`);
    return { ...checked.value, position };
  });
  const deck = await createContainer('deck', owner, { name, format: 'commander', bracket: 2 });
  await insertCards('deck', owner, deck.id, rows);
  console.log(`  deck "${name}": made, ${rows.length} cards`);
}

/* ---------- 4. Do it ---------- */

await connectPgOrExit();
const passwords = readPasswords();
let changedFile = false;

for (const account of ACCOUNTS) {
  if (!passwords[account.username]) { passwords[account.username] = newPassword(); changedFile = true; }
}
if (changedFile || !fs.existsSync(PASSWORD_FILE)) {
  const lines = ['# Test account passwords for the DEVELOPMENT server only. Not saved to git. Made by scripts/seed-test-accounts.mjs'];
  for (const account of ACCOUNTS) lines.push(`${account.username}=${passwords[account.username]}`);
  fs.writeFileSync(PASSWORD_FILE, `${lines.join('\n')}\n`, { mode: 0o600 });
}

const people = {};
for (const account of ACCOUNTS) {
  let user = await findUserByLogin(account.username);
  if (!user) {
    user = await createUser({
      email: `${account.username}@example.com`, username: account.username, name: account.name,
      password: passwords[account.username], roles: account.roles,
    });
    console.log(`${account.username}: made`);
  } else {
    // (Keep the account, but make sure its password and rights are the ones in the file)
    await setPassword(user.id, passwords[account.username]);
    await setRoles(user.id, account.roles);
    console.log(`${account.username}: already there, password and rights set again`);
  }
  // Prove the saved password really works for a sign-in
  const saved = await findUserByLogin(account.username);
  if (!saved?.password || !(await bcrypt.compare(passwords[account.username], saved.password))) throw new Error(`${account.username}: the password check failed`);
  people[account.username] = saved;
  console.log(`  rights: ${account.roles.length ? account.roles.join(', ') : 'none'}`);
}

// The sample decks, for test-user
const owner = people['test-user'].id;
const existing = new Set((await listContainers('deck', owner, { skip: 0, limit: 100 })).rows.map((d) => d.name.toLowerCase()));
console.log('test-user decks:');
const commander = await lookUp(COMMANDER);
const good = [];
for (const name of GOOD_CARDS) good.push(await lookUp(name));
const bad = [];
for (const name of BAD_CARDS) bad.push(await lookUp(name));
await makeDeck(owner, existing, 'Test: Lara Croft (clean)', good, commander);
await makeDeck(owner, existing, 'Test: Lara Croft (has problems)', [...good, ...bad], commander);

console.log(`\nDone. Passwords are in ${path.basename(PASSWORD_FILE)} (not printed, not saved to git).`);
await closePg();
