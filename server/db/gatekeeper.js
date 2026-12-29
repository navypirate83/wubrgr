/* =====================================================================
   THE GATEKEEPER'S RESULTS, IN POSTGRES
   The owner's computer sends the result of each Gatekeeper run; the
   Admin page reads them. Only the newest 30 runs are kept.
   ===================================================================== */

import { desc, eq, notInArray, sql } from 'drizzle-orm';
import { db } from './client.js';
import { gatekeeperRuns } from './schema.js';

export const KEEP_RUNS = 30;

// Save a run. A run sent again (after an approval, say) replaces what was there, in one step.
export async function saveRun(run) {
  const values = { ...run, uploadedAt: new Date() };
  await db().insert(gatekeeperRuns).values(values).onConflictDoUpdate({ target: gatekeeperRuns.name, set: values });
  // Throw away everything older than the newest 30
  const keep = db().select({ id: gatekeeperRuns.id }).from(gatekeeperRuns).orderBy(desc(gatekeeperRuns.ranAt)).limit(KEEP_RUNS);
  await db().delete(gatekeeperRuns).where(notInArray(gatekeeperRuns.id, keep));
}

// What the Admin page shows: the newest run, the newest good one (when the newest failed), how many photos
// wait for approval, and when the computer was last heard from
export async function gatekeeperSummary() {
  const [latest] = await db().select().from(gatekeeperRuns).orderBy(desc(gatekeeperRuns.ranAt)).limit(1);
  if (!latest) return { latest: null, lastGood: null, waiting: 0, lastHeard: null };
  const [lastGood] = latest.ok ? [] : await db().select().from(gatekeeperRuns).where(eq(gatekeeperRuns.ok, true)).orderBy(desc(gatekeeperRuns.ranAt)).limit(1);
  const totals = await db().execute(sql`
    select coalesce(sum(jsonb_array_length(items)) filter (where not approved), 0)::int as waiting,
           max(uploaded_at) as heard from gatekeeper_runs`);
  return { latest, lastGood: lastGood ?? null, waiting: totals.rows[0].waiting, lastHeard: new Date(totals.rows[0].heard).toISOString() };
}
