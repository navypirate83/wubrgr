/* =====================================================================
   THE CHAT EDITING SWITCHES AND CHANGE LOG, IN POSTGRES
   A chat assistant may only LOOK at an account, unless the person switches
   deck editing on. This file is the one place that reads and writes:
   - the account's two switches ("Deck editing" and "may make new decks")
   - each deck's own switch, whether a chat assistant made it, and its
     rules for chat (which cards may be added, and a budget)
   - the latest changes a chat assistant made to a deck, each with what was
     there just before (so the change can be undone): a copy of the deck
     for a change to the deck, or the old rules for a change to the rules
   An account or deck with no row has everything OFF, which is the start.
   Every search is filtered by the owner.
   ===================================================================== */

import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from './client.js';
import { chatAccess, deckChat, deckChatChanges } from './schema.js';
import { pgError } from './errors.js';
import { recordAudit, whoIsAsking } from './chatAudit.js';

// The most changes kept for one deck (each holds a copy of the deck, so only a few)
export const MAX_CHANGES = 10;

// What a deck with no row has
const NO_DECK_CHAT = { editable: false, madeByChat: false, rules: {} };

// "These tables are not in the database yet" (the server was updated before the 0009 migration was run).
// Looking then answers "everything is off", so the look-only chat tools keep working; nothing can be switched on.
const tablesMissing = (err) => pgError(err)?.code === '42P01';
async function orOff(read, off) {
  try { return await read(); } catch (err) { if (tablesMissing(err)) return off; throw err; }
}

/* ---------- the account's switches ---------- */

// The account's switches: { deckEditing, newDecks }. Off until the person turns editing on.
export async function getAccess(owner, tx = db()) {
  const [row] = await orOff(() => tx.select().from(chatAccess).where(eq(chatAccess.owner, owner)).limit(1), []);
  return { deckEditing: row?.deckEditing ?? false, newDecks: row?.newDecks ?? true };
}

// Change one or both switches (only the ones given)
export async function setAccess(owner, changes) {
  const values = {};
  if (typeof changes.deckEditing === 'boolean') values.deckEditing = changes.deckEditing;
  if (typeof changes.newDecks === 'boolean') values.newDecks = changes.newDecks;
  await db().insert(chatAccess).values({ owner, ...values })
    .onConflictDoUpdate({ target: chatAccess.owner, set: { ...values, updatedAt: new Date() } });
  return getAccess(owner);
}

/* ---------- one deck's switch and rules ---------- */

// One deck's chat state: { editable, madeByChat, rules }
export async function getDeckChat(owner, deckId, tx = db()) {
  const [row] = await orOff(() => tx.select().from(deckChat).where(and(eq(deckChat.deck, deckId), eq(deckChat.owner, owner))).limit(1), []);
  return row ? { editable: row.editable, madeByChat: row.madeByChat, rules: row.rules ?? {} } : { ...NO_DECK_CHAT };
}

// Every deck of this account that has a row: Map of deck id -> { editable, madeByChat, rules }
export async function listDeckChat(owner) {
  const rows = await orOff(() => db().select().from(deckChat).where(eq(deckChat.owner, owner)), []);
  return new Map(rows.map((row) => [row.deck, { editable: row.editable, madeByChat: row.madeByChat, rules: row.rules ?? {} }]));
}

// Change a deck's chat state (only the parts given). The deck must be this account's: the caller checks.
export async function setDeckChat(owner, deckId, changes, tx = db()) {
  const values = {};
  if (typeof changes.editable === 'boolean') values.editable = changes.editable;
  if (typeof changes.madeByChat === 'boolean') values.madeByChat = changes.madeByChat;
  if (changes.rules !== undefined) values.rules = changes.rules;
  await tx.insert(deckChat).values({ deck: deckId, owner, ...values })
    .onConflictDoUpdate({ target: deckChat.deck, set: { ...values, updatedAt: new Date() } });
  return getDeckChat(owner, deckId, tx);
}

/* ---------- the change log ---------- */

// A change as the app shows it (never the copy of the deck)
const changeJson = (row) => ({ id: row.id, summary: row.summary, madeBy: row.madeBy, at: row.createdAt });

// The latest changes to this account's decks, newest first: Map of deck id -> [{ id, summary, madeBy, at }]
export async function listChanges(owner, deckIds = null) {
  const where = deckIds ? and(eq(deckChatChanges.owner, owner), inArray(deckChatChanges.deck, deckIds)) : eq(deckChatChanges.owner, owner);
  if (deckIds && deckIds.length === 0) return new Map();
  const rows = await db().select({
    id: deckChatChanges.id, deck: deckChatChanges.deck, summary: deckChatChanges.summary, madeBy: deckChatChanges.madeBy, createdAt: deckChatChanges.createdAt,
  }).from(deckChatChanges).where(where).orderBy(desc(deckChatChanges.createdAt), desc(deckChatChanges.id));
  const out = new Map();
  for (const row of rows) out.set(row.deck, [...(out.get(row.deck) ?? []), changeJson(row)]);
  return out;
}

// Note a change (inside the given transaction), then keep only the newest few for that deck.
// The same step also writes the change's line in the activity log (db/chatAudit.js) when a chat assistant's
// request is being answered, so a change that lands always has its line, and a change that is undone never does.
export async function addChange(owner, deckId, { summary, madeBy, before, deckName }, tx = db()) {
  await tx.insert(deckChatChanges).values({ owner, deck: deckId, summary: String(summary).slice(0, 300), madeBy: String(madeBy ?? '').slice(0, 100), before });
  const asking = whoIsAsking();
  if (asking) {
    await recordAudit(owner, { ability: asking.ability, madeBy, deckName, what: summary, result: 'changed' }, tx);
    asking.changeLogged = true;
  }
  const kept = await tx.select({ id: deckChatChanges.id }).from(deckChatChanges)
    .where(eq(deckChatChanges.deck, deckId)).orderBy(desc(deckChatChanges.createdAt), desc(deckChatChanges.id));
  const old = kept.slice(MAX_CHANGES).map((row) => row.id);
  if (old.length > 0) await tx.delete(deckChatChanges).where(inArray(deckChatChanges.id, old));
}

// One change of this account's deck, with its copy of the deck, or null
export async function getChange(owner, deckId, id) {
  if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) return null;
  const [row] = await db().select().from(deckChatChanges)
    .where(and(eq(deckChatChanges.id, id), eq(deckChatChanges.deck, deckId), eq(deckChatChanges.owner, owner))).limit(1);
  return row ?? null;
}

// A change and every later one of the same deck, oldest first (they are undone together)
export async function listChangesFrom(owner, deckId, from) {
  return db().select().from(deckChatChanges)
    .where(and(eq(deckChatChanges.deck, deckId), eq(deckChatChanges.owner, owner), gte(deckChatChanges.createdAt, from)))
    .orderBy(asc(deckChatChanges.createdAt), asc(deckChatChanges.id));
}

// Forget a change and every later one of the same deck (they are undone together)
export async function deleteChangesFrom(deckId, from, tx = db()) {
  await tx.delete(deckChatChanges).where(and(eq(deckChatChanges.deck, deckId), gte(deckChatChanges.createdAt, from)));
}
