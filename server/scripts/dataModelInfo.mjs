/* =====================================================================
   WHAT EACH TABLE IS FOR, AND HOW A COLUMN IS DESCRIBED IN PLAIN WORDS
   Shared by make-data-model.mjs (docs/data-model.md) and anything else that
   describes the tables, so the wording is written once. Only the one-line
   description of each table (ABOUT) is written by hand; everything else is
   read from server/db/schema.js.
   ===================================================================== */

import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../db/schema.js';

// What each table is for (the only part written by hand), in the order they are shown
export const ABOUT = {
  users: ['User', 'One account. Every "owner" link points here. The password is stored scrambled (bcrypt), never sent back; the account needs a password or a Google id; the rights (roles) can only be prism, aiscan, trainer or admin.'],
  user_settings: ['Settings', 'App settings that follow the account (theme, price store, sorts, cards across...), kept as one box of values. The server checks every value before saving; the box is only ever read and saved as a whole.'],
  binders: ['Binder', 'One binder. Its cards are separate rows. A person cannot have two binders with the same name (capitals ignored).'],
  binder_cards: ['Binder card', 'One card in a binder. Its page and pocket numbers only keep the cards in order. Deleting the binder deletes these.'],
  lists: ['List', 'A named list of cards, with how its notebook looks (cover color, symbol, where the name is written). Names are unique per owner (capitals ignored).'],
  list_cards: ['List card', 'One card on a list, in order (position 0, 1, 2...). Deleting the list deletes these.'],
  decks: ['Deck', 'A deck in one format (the server checks it against the 16 formats). Names are unique per owner.'],
  deck_cards: ['Deck card', 'One card in a deck. It has NO link to the binder cards: "do I own it" is worked out by counting, never stored. Deleting the deck deletes these.'],
  shares: ['Share link', 'One row while a binder, list or deck is shared by QR code. The token is the secret part of the link. It points at exactly one of the three and goes when that is deleted or sharing stops.'],
  oauth_clients: ['Chat app (sign-in)', 'A chat app (like Claude) that has introduced itself so it can ask people to connect: its name and the web addresses it may send people back to. Shared, no owner. It is kept even after every connection to it is cut off: only expired codes and tokens are cleaned up.'],
  oauth_codes: ['Chat sign-in code', 'The short-lived, single-use code handed back to a chat app after the person says yes on our own page. The app swaps it for tokens. Only a fingerprint of the code is kept, and it goes when the account does.'],
  oauth_grants: ['Chat connection', 'One row per connection a person has allowed (a chat app and the address it may use). This is the list in Settings, Chat Assistants; deleting a row disconnects the app at once. It goes when the account does.'],
  oauth_tokens: ['Chat connection tokens', 'The two tokens of a connection: a short-lived one that opens the chat door and a longer one that is swapped for a new pair. Only fingerprints are kept, never the token itself. They go when their connection does.'],
  chat_access: ['Chat editing switches', 'One row per account that has ever flipped them: may a chat assistant change decks at all (off until the person turns it on), and may it make new decks. Only the app can write here; a chat assistant has no way to.'],
  deck_chat: ['Deck chat settings', 'One row per deck with something to remember: may a chat assistant change THIS deck, was it made by one, and its rules for chat (which cards may be added, and a budget). Deleting the deck deletes it.'],
  deck_chat_changes: ['Deck changes from chat', 'The newest 10 changes a chat assistant made to a deck or its rules for chat, each with what was there just before (the deck\'s cards, or the old rules), so the person can undo it. Deleting the deck deletes these.'],
  gatekeeper_runs: ['Gatekeeper run', 'What the photo Gatekeeper on the owner\'s computer found in one run: which saved scan photos are recorded as the right card, which are wrong and what the real card is, and whether the owner has approved them. Only results are sent, never photos. It belongs to no account, only admins can read it, and only the newest 30 runs are kept.'],
  chat_audit_log: ['Chat door activity log', 'One line for every tool call a chat assistant makes at the chat door (a look, a change, or a refusal, including asking for an ability that does not exist) and for every undo: when, who, what was asked for, the deck it touched (by name, copied in), what happened and the result. It is only ever added to (Undo never removes a line, unlike the undo history above). Lines older than a year are deleted. Deleting a deck keeps its lines; deleting the account deletes them.'],
  prism_sets: ['PRISM set', 'Commander decks that share physical cards. The app saves a whole set at a time (the newest copy wins), so decks, pins and marks live in boxes inside the row.'],
  refresh_tokens: ['Refresh token', '"Stay signed in". Only a fingerprint of the token is kept. Expired rows are cleared when someone signs in (no timer).'],
  deleted_logins: ['Deleted login', 'When an account is deleted, the fingerprints of its logins are kept (and nothing else: no name, email or account id) so a device still holding one is told "This account was deleted".'],
  password_resets: ['Password reset', 'Emailed reset codes: one row per account, up to 5 codes at once (each a fingerprint and an end time).'],
  login_tries: ['Login try', 'Wrong passwords typed for names with no account, so a made-up name is paused exactly like a real one. No owner.'],
  scryfall_cache: ['Scryfall cache', 'Saved answers from Scryfall, shared by everyone. No owner.'],
  training_photos: ['Scanner training photos', 'The record of each photo sent by a trainer account (what the scanner said, what the card turned out to be, why it was kept). The picture itself is a file in Cloudflare R2. Kept when the account is deleted: the owner just becomes empty.'],
  request_stats: ['Health numbers', 'For the admin Health page: one row per route per hour, counting requests, failures, total time and how many fell in each speed group. Counts only: no owner, no person, no request contents. Rows older than 30 days are deleted.'],
  recent_errors: ['Recent errors', 'For the admin Health page: the newest 200 failed requests (time, route, and a cleaned message with no emails or typed values). No owner. Rows older than 30 days are deleted.'],
  help_chunks: ['Searchable Help', 'The vector store for "Ask the Help": each row is a chunk of the Help text with the 384 numbers that stand for its meaning. Kept up to date once a day at midnight UTC. No owner: it is the same instructions for everybody (PRISM and Admin topics are only searched for people with those rights).'],
  help_search_state: ['Help search check', 'One row remembering when the daily Help check last ran.'],
};

// A column's type in plain words
export function plainType(column) {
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
export function plainDefault(column) {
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


// The table object for a table name
export function tableFor(tableName) {
  const table = Object.values(schema).find((value) => { try { return getTableConfig(value).name === tableName; } catch { return false; } });
  if (!table) throw new Error(`No table called ${tableName} in db/schema.js`);
  return table;
}
