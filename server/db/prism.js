/* =====================================================================
   PRISM SETS IN POSTGRES
   The functions that read and write an account's PRISM sets (see
   routes/prism.js for the rules about what a set may hold). A set belongs to
   one account; every function here is filtered by that owner, so nobody can
   reach anyone else's.
   ===================================================================== */

import { and, asc, count, eq, sql } from 'drizzle-orm';
import { db } from './client.js';
import { prismSets } from './schema.js';

// An account's sets, the oldest first
export async function listSets(owner) {
  return db().select().from(prismSets).where(eq(prismSets.owner, owner)).orderBy(asc(prismSets.createdAt), asc(prismSets.id));
}

export async function countSets(owner) {
  const [row] = await db().select({ n: count() }).from(prismSets).where(eq(prismSets.owner, owner));
  return row.n;
}

export async function setExists(owner, clientId) {
  const [row] = await db().select({ id: prismSets.id }).from(prismSets).where(and(eq(prismSets.owner, owner), eq(prismSets.clientId, clientId))).limit(1);
  return !!row;
}

// How much room the account's OTHER sets take (each written out as text), so one account can't fill the database
export async function otherSetsBytes(owner, clientId) {
  const result = await db().execute(sql`
    select coalesce(sum(octet_length(to_jsonb(p)::text)), 0)::bigint as bytes
    from prism_sets p where p.owner = ${owner} and p.client_id <> ${clientId}`);
  return Number(result.rows[0].bytes);
}

// Save a set: made if new, replaced if it exists (the newest save is simply the one kept). Gives the saved row.
export async function saveSet(owner, clientId, fields) {
  const now = new Date();
  const [row] = await db().insert(prismSets).values({ ...fields, owner, clientId }).onConflictDoUpdate({
    target: [prismSets.owner, prismSets.clientId],
    set: { ...fields, updatedAt: now },
  }).returning();
  return row;
}

// Delete a set (fine if it's already gone)
export async function deleteSet(owner, clientId) {
  await db().delete(prismSets).where(and(eq(prismSets.owner, owner), eq(prismSets.clientId, clientId)));
}
