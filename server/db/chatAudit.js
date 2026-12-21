/* =====================================================================
   THE CHAT DOOR'S ACTIVITY LOG, IN POSTGRES
   One line for every tool call a chat assistant makes at the chat door
   (looking, changing, or being refused) and for every undo the person does.
   Each line says: when, who, what was asked for, which deck it touched,
   what happened, and the result (looked, changed, refused or undone).
   WHY IT IS ITS OWN TABLE: the undo history (deck_chat_changes) keeps only
   the newest 10 changes and is emptied by Undo, so it cannot be an audit
   log. This one is only ever added to.
   HOW A LINE IS WRITTEN (so it cannot say something that did not happen):
   - A change that lands writes its line INSIDE the same all-or-nothing step
     that changes the deck (see addChange in db/chatAccess.js), so either
     both happen or neither does.
   - A look, a refusal, or an ability that does not exist is written right
     after the answer is known (utils/chatAudit.js).
   - An undo writes its line inside the undo's own step (routes/chatAccess.js).
   Lines older than a year are deleted whenever a new line is written for the
   same account. Every read and write is filtered by the owner.
   ===================================================================== */

import { AsyncLocalStorage } from 'node:async_hooks';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from './client.js';
import { chatAuditLog } from './schema.js';

// How long a line is kept
export const KEEP_DAYS = 365;

// Who is asking right now. The chat door sets this around each tool call, so a change deep inside it can
// write its own line without being told who asked: { owner, ability, madeBy, changeLogged }
const asking = new AsyncLocalStorage();
export const whoIsAsking = () => asking.getStore();
export const whileAsking = (store, work) => asking.run(store, work);

// Shorten text to fit one line of the log
export const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Write one line (inside the given transaction, if there is one), and delete this account's lines older than a year.
// Gives nothing back. "line": { ability, madeBy, deckName, what, result }
export async function recordAudit(owner, line, tx = db()) {
  await tx.insert(chatAuditLog).values({
    owner,
    madeBy: clip(line.madeBy, 100),
    ability: clip(line.ability, 100) || 'unknown',
    deckName: clip(line.deckName, 200),
    what: clip(line.what, 300) || 'No details.',
    result: line.result,
  });
  const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
  await tx.delete(chatAuditLog).where(and(eq(chatAuditLog.owner, owner), lt(chatAuditLog.createdAt, cutoff)));
}

// An account's lines, newest first, "limit" at a time starting after the first "offset" of them
// (the Admin page's Chat activity list asks for 100 at a time; the tests read the newest ones)
export async function listAudit(owner, limit = 100, offset = 0) {
  return db().select().from(chatAuditLog).where(eq(chatAuditLog.owner, owner))
    .orderBy(desc(chatAuditLog.createdAt), desc(chatAuditLog.id)).limit(limit).offset(offset);
}
