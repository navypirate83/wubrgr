/* =====================================================================
   TEST HELPERS: LOOKING AT (AND BENDING) ACCOUNT ROWS DIRECTLY
   Tests sometimes need to look straight into the account tables, or
   change a row to pretend time has passed (like ending a pause early).
   These small helpers do that, so the tests read clearly.
   ===================================================================== */

import { count, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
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
