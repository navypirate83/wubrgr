/* =====================================================================
   TEST HELPERS: LOOKING AT (AND BENDING) ACCOUNT ROWS DIRECTLY
   Tests sometimes need to look straight into the account tables, or
   change a row to pretend time has passed (like ending a pause early).
   These small helpers do that, so the tests read clearly.
   ===================================================================== */

import { count, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { createContainer, insertCards } from '../../db/collections.js';
import { refreshTokens, users } from '../../db/schema.js';

// One account row by id (or null)
export async function userById(id) {
  const [row] = await db().select().from(users).where(eq(users.id, String(id)));
  return row ? { ...row, _id: row.id } : null;
}

// One account row by email (or null)
export async function userByEmail(email) {
  const [row] = await db().select().from(users).where(sql`lower(${users.email}) = ${email.toLowerCase()}`);
  return row ? { ...row, _id: row.id } : null;
}

// Change some columns of one account row (like lockedUntil, to pretend a pause is over)
export async function patchUser(id, patch) {
  await db().update(users).set(patch).where(eq(users.id, String(id)));
}

// How many accounts match (all of them with no condition)
export async function countUsers(where) {
  const [row] = await db().select({ n: count() }).from(users).where(where);
  return row.n;
}

// How many "stay signed in" rows match (all of them with no condition)
export async function countTokens(where) {
  const [row] = await db().select({ n: count() }).from(refreshTokens).where(where);
  return row.n;
}

// One "stay signed in" row by its fingerprint (or null)
export async function tokenRow(tokenHash) {
  const [row] = await db().select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
  return row ?? null;
}

// The first "stay signed in" row (or null)
export async function firstToken() {
  const [row] = await db().select().from(refreshTokens).limit(1);
  return row ?? null;
}

/* ---------- binders, lists, decks and cards ---------- */

// How many rows of a table match (all of them with no condition)
export async function countRows(table, where) {
  const [row] = await db().select({ n: count() }).from(table).where(where);
  return row.n;
}

// One row of a table by id (or null), with "_id" too
export async function rowById(table, id) {
  const [row] = await db().select().from(table).where(eq(table.id, String(id)));
  return row ? { ...row, _id: row.id } : null;
}

let counter = 0;
const named = (word, values) => ({ name: `${word} ${(counter += 1)}`, ...values });

// Make a binder, list or deck straight in the database for an owner (an account row or its id)
export async function makeBinder(owner, values = {}) {
  const row = await createContainer('binder', String(owner.id ?? owner), named('Binder', values));
  return { ...row, _id: row.id };
}
export async function makeList(owner, values = {}) {
  const row = await createContainer('list', String(owner.id ?? owner), named('List', values));
  return { ...row, _id: row.id };
}
export async function makeDeck(owner, values = {}) {
  const row = await createContainer('deck', String(owner.id ?? owner), named('Deck', values));
  return { ...row, _id: row.id };
}

// Put one card (or several) into a binder straight in the database
export async function putBinderCards(owner, binder, cards) {
  await insertCards('binder', String(owner.id ?? owner), String(binder.id ?? binder), cards);
}
