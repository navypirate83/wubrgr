/* =====================================================================
   KEEPING THE SEARCHABLE COPY OF THE HELP UP TO DATE
   server/data/help-chunks.json holds the Help's words, cut into chunks
   (made by scripts/help-chunks.mjs). The table help_chunks holds the same
   chunks with their AI numbers. This file brings the table up to date:
     - only new or changed chunks are sent to the AI
     - chunks that are gone from the list are removed
   It runs once a day at MIDNIGHT UTC (a fixed time wherever you live).
   At server start it runs if the table is empty, today's check was missed,
   or the Help text that came with this server differs from the table (so a
   deploy with new Help text shows up in the search straight away). Restarts
   with nothing new don't repeat it. Between checks
   it never touches the database, so the database can still sleep.
   If anything goes wrong it writes one log line and the server carries on.
   ===================================================================== */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inArray, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { helpChunks, helpSearchState } from '../db/schema.js';
import { embed, embeddingConfigured } from './embed.js';
import { log } from './log.js';

// The list of chunks that came with this copy of the server
const CHUNKS_FILE = new URL('../data/help-chunks.json', import.meta.url);
// The one row of help_search_state that remembers the last check
const STATE_ID = 'daily';

export const readChunks = () => JSON.parse(readFileSync(CHUNKS_FILE, 'utf8'));

// A chunk's name in the table: its section and part number
const chunkId = (c) => `${c.section}#${c.part}`;
// A short code made from a chunk's words: if the words change, the code changes
const fingerprint = (c) => createHash('sha256').update(`${c.topic}\n${c.title}\n${c.text}`).digest('hex').slice(0, 16);

// Only one check at a time: a second caller gets the answer of the one already running
let running = null;

// Bring the table up to date with the chunk list. Gives back how much changed.
// ("chunks" and "embedder" can be handed in, so the tests can use made-up ones)
export function syncHelp({ chunks = readChunks(), embedder = embed } = {}) {
  running ??= doSync(chunks, embedder).finally(() => { running = null; });
  return running;
}

async function doSync(chunks, embedder) {
  // An empty or muddled list would wipe or damage the table, so stop instead
  if (chunks.length === 0) throw new Error('The list of Help chunks is empty');
  if (new Set(chunks.map(chunkId)).size !== chunks.length) throw new Error('Two Help chunks have the same name');

  // What the database has now, and so what is new, changed or gone
  const rows = await db().select({ id: helpChunks.id, fingerprint: helpChunks.fingerprint }).from(helpChunks);
  const saved = new Map(rows.map((r) => [r.id, r.fingerprint]));
  const changed = chunks.filter((c) => saved.get(chunkId(c)) !== fingerprint(c));
  const wanted = new Set(chunks.map(chunkId));
  const gone = [...saved.keys()].filter((id) => !wanted.has(id));

  // Ask the AI first. If that fails, nothing in the database has been touched.
  const numbers = await embedder(changed.map((c) => `${c.title}. ${c.text}`));

  // Save it all in one go, or not at all
  await db().transaction(async (tx) => {
    if (gone.length) await tx.delete(helpChunks).where(inArray(helpChunks.id, gone));
    if (changed.length) {
      await tx.insert(helpChunks)
        .values(changed.map((c, i) => ({
          id: chunkId(c), topic: c.topic, section: c.section, title: c.title, body: c.text,
          fingerprint: fingerprint(c), embedding: numbers[i],
        })))
        // A chunk that is already there is written over with the new words and numbers
        .onConflictDoUpdate({
          target: helpChunks.id,
          set: {
            topic: sql`excluded.topic`, section: sql`excluded.section`, title: sql`excluded.title`, body: sql`excluded.body`,
            fingerprint: sql`excluded.fingerprint`, embedding: sql`excluded.embedding`, updatedAt: sql`now()`,
          },
        });
    }
    await tx.insert(helpSearchState).values({ id: STATE_ID, checkedAt: new Date() })
      .onConflictDoUpdate({ target: helpSearchState.id, set: { checkedAt: new Date() } });
  });

  const result = { changed: changed.length, removed: gone.length, total: chunks.length };
  log.info('help_index_checked', result);
  return result;
}

// How many chunks are in the table, and when it was last checked (for the admin Health page)
export async function helpIndexStatus() {
  const [{ count }] = await db().select({ count: sql`count(*)::int` }).from(helpChunks);
  const [state] = await db().select().from(helpSearchState);
  return { chunks: count, checkedAt: state?.checkedAt ?? null };
}

// Is a check owed? Yes if the table is empty, or nothing has been checked since today's midnight UTC
export async function checkIsDue(now = new Date()) {
  const { chunks, checkedAt } = await helpIndexStatus();
  const midnight = new Date(now);
  midnight.setUTCHours(0, 0, 0, 0);
  return chunks === 0 || !checkedAt || checkedAt < midnight;
}

// Does the table differ from the chunk list that came with this server? (New, changed or gone pieces.)
// It only compares short codes, so it never calls the AI. This is how a deploy with new Help text
// gets noticed straight away instead of waiting for midnight.
export async function helpHasChanged(chunks = readChunks()) {
  const rows = await db().select({ id: helpChunks.id, fingerprint: helpChunks.fingerprint }).from(helpChunks);
  const saved = new Map(rows.map((r) => [r.id, r.fingerprint]));
  if (saved.size !== chunks.length) return true;
  return chunks.some((c) => saved.get(chunkId(c)) !== fingerprint(c));
}

// Run something and, if it fails, say so in the log instead of stopping the server
async function safely(job) {
  try {
    await job();
  } catch (err) {
    log.warn('help_index_failed', { message: err.message });
  }
}

// How long from "now" until the next midnight UTC, in milliseconds
export function msUntilMidnightUtc(now = new Date()) {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next - now;
}

// Wait until the next midnight UTC, check, then wait for the one after
function waitForMidnight() {
  // (a few seconds past midnight, so a clock that is a touch early can't land on the day before;
  //  "unref" means this waiting never keeps the program running by itself)
  setTimeout(async () => { await safely(syncHelp); waitForMidnight(); }, msUntilMidnightUtc() + 5000).unref();
}

// Called once when the server starts
export function startHelpIndex() {
  if (!embeddingConfigured()) {
    log.warn('help_index_not_configured', {});
    return;
  }
  // (not waited for: the server starts answering straight away)
  safely(async () => { if ((await checkIsDue()) || (await helpHasChanged())) await syncHelp(); });
  waitForMidnight();
}
