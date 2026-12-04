/* =====================================================================
   WRITE docs/data-model.md FROM THE TABLE DEFINITIONS
   The page that describes every table is made from server/db/schema.js
   itself, so it can never say something the database doesn't. Only the
   one-line description of each table (below) is written by hand.
   Run it from the server folder after changing the tables:
     node scripts/make-data-model.mjs
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../db/schema.js';

// What each table is for (the only part written by hand), in the order they are shown
const ABOUT = {
  users: ['User', 'One account. Every "owner" link points here. The password is stored scrambled (bcrypt), never sent back; the account needs a password or a Google id; the rights (roles) can only be prism, aiscan, trainer or admin.'],
  user_settings: ['Settings', 'App settings that follow the account (theme, price store, sorts, cards across...), kept as one box of values. The server checks every value before saving; the box is only ever read and saved as a whole.'],
  binders: ['Binder', 'One binder. Its cards are separate rows. A person cannot have two binders with the same name (capitals ignored).'],
  binder_cards: ['Binder card', 'One card in one binder pocket (one card per pocket). Deleting the binder deletes these.'],
  lists: ['List', 'A named list of cards. Names are unique per owner (capitals ignored).'],
  list_cards: ['List card', 'One card on a list, in order (position 0, 1, 2...). Deleting the list deletes these.'],
  decks: ['Deck', 'A deck in one format (the server checks it against the 16 formats). Names are unique per owner.'],
  deck_cards: ['Deck card', 'One card in a deck. It has NO link to the binder cards: "do I own it" is worked out by counting, never stored. Deleting the deck deletes these.'],
  prism_sets: ['PRISM set', 'Commander decks that share physical cards. The app saves a whole set at a time (the newest copy wins), so decks, pins and marks live in boxes inside the row.'],
  refresh_tokens: ['Refresh token', '"Stay signed in". Only a fingerprint of the token is kept. Expired rows are cleared when someone signs in (no timer).'],
  deleted_logins: ['Deleted login', 'When an account is deleted, the fingerprints of its logins are kept (and nothing else: no name, email or account id) so a device still holding one is told "This account was deleted".'],
  password_resets: ['Password reset', 'Emailed reset codes: one row per account, up to 5 codes at once (each a fingerprint and an end time).'],
  login_tries: ['Login try', 'Wrong passwords typed for names with no account, so a made-up name is paused exactly like a real one. No owner.'],
  scryfall_cache: ['Scryfall cache', 'Saved answers from Scryfall, shared by everyone. No owner.'],
};

// A column's type in plain words
function plainType(column) {
  const type = column.getSQLType();
  if (type.startsWith('timestamp')) return 'date and time';
  if (type === 'text') return column.columnType === 'PgArray' ? 'list of text' : 'text';
  if (type.endsWith('[]')) return 'list of text';
  if (type === 'jsonb') return 'box of values (JSON)';
  if (type === 'boolean') return 'true/false';
  if (type === 'integer' || type === 'bigint') return 'whole number';
  return type;
}

// A column's default, in plain words ("" when there is none)
function plainDefault(column) {
  if (!column.hasDefault) return '';
  const value = column.default;
  // A default the database works out (written as a piece of SQL)
  const text = typeof value === 'object' && value?.queryChunks
    ? value.queryChunks.map((chunk) => (typeof chunk === 'string' ? chunk : (chunk.value ?? []).join(''))).join('')
    : null;
  if (text !== null) {
    if (text.includes('gen_random_uuid')) return 'made by the database';
    if (text.includes('now()')) return 'the current time';
    if (text.includes("'{}'") || text.includes("'[]'")) return 'empty';
    return text;
  }
  if (value === undefined) return column.name.endsWith('_at') ? 'the current time' : 'set by itself';
  return String(value);
}

const lines = [];
const write = (text = '') => lines.push(text);

write('# WUBRG\'r data model');
write();
write('The server keeps its data in **PostgreSQL** (hosted on Neon), through Drizzle. The table definitions are in `server/db/schema.js`,');
write('and the saved changes that build them are in `server/drizzle/`. This page is written from those definitions by');
write('`server/scripts/make-data-model.mjs`, so it cannot disagree with the database.');
write();
write('Ids are text of 24 letters and digits, made by the database (accounts that came from the old MongoDB keep their old ids).');
write('The scanner\'s training photos and AI model files are NOT in Postgres: they are still kept as files in MongoDB until they move to file storage.');
write();
write('**Owner** marks the column that says who a row belongs to. Every route filters by the signed-in account, so a person can only read or change their own rows.');
write('`login_tries`, `scryfall_cache` and the AI files have no owner.');
write();
write('**Deleting.** Deleting an account deletes everything that belongs to it, in one step, because every table points at the account with "delete along with it". Deleting a binder, list or deck deletes that container\'s own cards only. Cards in a deck and cards in a binder are separate rows with no link between them, so removing one never touches the other.');
write();
write('## How the tables connect');
write();
write('```mermaid');
write('erDiagram');
write('  users ||--o{ binders : owns');
write('  binders ||--o{ binder_cards : holds');
write('  users ||--o{ lists : owns');
write('  lists ||--o{ list_cards : holds');
write('  users ||--o{ decks : owns');
write('  decks ||--o{ deck_cards : holds');
write('  users ||--o{ prism_sets : owns');
write('  users ||--o| user_settings : "has one"');
write('  users ||--o{ refresh_tokens : "stays signed in"');
write('  users ||--o| password_resets : "reset codes"');
write('```');

for (const [tableName, [title, about]] of Object.entries(ABOUT)) {
  const table = Object.values(schema).find((value) => { try { return getTableConfig(value).name === tableName; } catch { return false; } });
  if (!table) throw new Error(`No table called ${tableName} in db/schema.js`);
  const config = getTableConfig(table);
  write();
  write(`## ${title}`);
  write();
  write(`\`${tableName}\` · ${about}`);
  write();
  write('| Column | Type | Required | Default |');
  write('|---|---|---|---|');
  for (const column of config.columns) {
    const link = config.foreignKeys.find((fk) => fk.reference().columns.some((c) => c.name === column.name));
    const type = link ? `link to ${getTableConfig(link.reference().foreignTable).name}` : plainType(column);
    write(`| ${column.name} | ${type} | ${column.notNull ? 'yes' : 'no'} | ${plainDefault(column)} |`);
  }
  const rules = [
    ...config.checks.map((c) => c.name),
    ...config.indexes.filter((i) => i.config.unique).map((i) => i.config.name),
  ];
  if (rules.length > 0) {
    write();
    write(`Rules the database enforces: ${rules.map((r) => `\`${r}\``).join(', ')}.`);
  }
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'data-model.md');
fs.writeFileSync(out, `${lines.join('\n')}\n`);
console.log(`Wrote ${out}`);
