/* =====================================================================
   THE SCRYFALL ANSWER NOTEBOOK IN POSTGRES
   The small functions that read and write saved Scryfall answers (the
   logic about WHEN to use or refresh them is in utils/scryfallCache.js).
   Each row is one answer: what was asked (key), what kind it is, the
   answer itself (already trimmed), when it was fetched, when it turns
   "old" (expiresAt) and when it is thrown away (deleteAt). Shared by
   everyone; no owner.
   ===================================================================== */

import { and, eq, inArray, lte, ne, sql } from 'drizzle-orm';
import { db } from './client.js';
import { scryfallCache } from './schema.js';

// How many answers to write in one statement
const BATCH = 500;

// One saved answer, or null
export async function getAnswer(key) {
  const [row] = await db().select().from(scryfallCache).where(eq(scryfallCache.key, key)).limit(1);
  return row ?? null;
}

// The saved answers for these keys, leaving out one kind (the remembered "not found" ones)
export async function getAnswers(keys, exceptKind) {
  if (keys.length === 0) return [];
  return db().select().from(scryfallCache).where(and(inArray(scryfallCache.key, keys), ne(scryfallCache.kind, exceptKind)));
}

// Save answers (each { key, kind, data, fetchedAt, expiresAt, deleteAt }): a new key is added, a saved one is replaced
export async function saveAnswers(list) {
  // (One row per key: if a key is repeated, the last one wins)
  const byKey = new Map(list.map((row) => [row.key, row]));
  const rows = [...byKey.values()];
  for (let start = 0; start < rows.length; start += BATCH) {
    await db().insert(scryfallCache).values(rows.slice(start, start + BATCH)).onConflictDoUpdate({
      target: scryfallCache.key,
      set: {
        kind: sql`excluded.kind`, data: sql`excluded.data`, fetchedAt: sql`excluded.fetched_at`,
        expiresAt: sql`excluded.expires_at`, deleteAt: sql`excluded.delete_at`,
      },
    });
  }
}

export const saveAnswer = (row) => saveAnswers([row]);

// How much room the saved answers take, in bytes (each written out as text)
export async function notebookBytes() {
  const result = await db().execute(sql`select coalesce(sum(octet_length(to_jsonb(c)::text)), 0)::bigint as bytes from scryfall_cache c`);
  return Number(result.rows[0].bytes);
}

// Remove the answers fetched longest ago until about "bytes" bytes are gone. Gives how many were removed.
export async function removeOldest(bytes) {
  const removed = await db().execute(sql`
    delete from scryfall_cache where id in (
      select id from (
        select id, coalesce(sum(octet_length(to_jsonb(c)::text)) over (order by fetched_at, id rows between unbounded preceding and 1 preceding), 0) as before
        from scryfall_cache c
      ) running
      where before < ${Math.ceil(bytes)}
    ) returning id`);
  return removed.rows.length;
}

// MongoDB threw out answers past their deleteAt by itself; here that is done when the notebook is tidied
export async function removeExpired(now = new Date()) {
  const removed = await db().delete(scryfallCache).where(lte(scryfallCache.deleteAt, now)).returning({ id: scryfallCache.id });
  return removed.length;
}
