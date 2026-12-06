/* =====================================================================
   LOOK IT UP, REMEMBERING THE ANSWER
   cachedLookup() is how every route gets Scryfall data:
     1. Is the answer in the notebook and still fresh? Use it. Scryfall
        is not contacted at all.
     2. Otherwise ask Scryfall (through the polite client), write the
        answer in the notebook, and return it.
     3. If Scryfall can't be reached or is busy, but an OLD answer is in
        the notebook, return that (marked "stale") instead of an error.
   Two people asking for the same thing at the same moment share one
   lookup.
   "NOT FOUND" IS REMEMBERED TOO, for an hour: everybody shares one slow
   line to Scryfall, so asking again and again for cards that don't exist
   would hold everyone else's lookups up. (An hour, not longer, because a
   brand-new card might be added to Scryfall at any time.)
   THE NOTEBOOK HAS A SIZE LIMIT (trimCache below): the whole database is
   small and is shared with everybody's binders, so the notebook may take
   up to MAX_CACHE_MB of it. Past that, the answers fetched longest ago
   are removed first. Nothing is lost by that: they are only copies, and
   the next lookup asks Scryfall again.
   ===================================================================== */

import { getAnswer, notebookBytes, removeExpired, removeOldest, saveAnswer } from '../db/scryfall.js';
import { ScryfallError } from './scryfallClient.js';
import { log } from './log.js';

// How long a "not found" answer is remembered, and the label its row carries in the notebook
const MISSING_MS = 60 * 60 * 1000;
export const MISSING = 'missing';

// How long an old answer is kept as a safety net (30 days past its expiry)
const KEEP_OLD_MS = 30 * 24 * 60 * 60 * 1000;

// Lookups running right now, by key
const running = new Map();

// The most room the notebook may take in the database (megabytes), and how low a tidy-up brings it (so the
// next few answers don't set off another one straight away)
const MAX_CACHE_MB = Number(process.env.SCRYFALL_CACHE_MAX_MB) > 0 ? Number(process.env.SCRYFALL_CACHE_MAX_MB) : 150;
const TRIM_TO = 0.8;
// The size is looked at no more often than this (looking costs a little each time)
const CHECK_EVERY_MS = 10 * 60 * 1000;
let lastCheck = 0;

// Bring the notebook back under its limit by removing the answers fetched longest ago.
// "maxBytes" is the limit (the tests pass a small one). Gives how many answers were removed.
export async function trimCache({ maxBytes = MAX_CACHE_MB * 1024 * 1024 } = {}) {
  // First, throw out answers past their throw-away date (the old database did this by itself on a clock; this
  // runs only when the notebook is being tidied, which only happens after an answer was written)
  await removeExpired();
  // How big is it? (Asked of the database itself, which adds up each answer's size.)
  let over = (await notebookBytes()) - maxBytes;
  if (over <= 0) return 0;
  // Over the limit: remove the oldest until it is down to 80% of the limit
  over += maxBytes * (1 - TRIM_TO);
  return removeOldest(over);
}

// After an answer is written: now and then (not every time), check the size in the background. A problem here
// must never spoil the lookup that set it off, so it is only written in the log.
// (Also called after the "many cards at once" lookup writes its answers: see scryfallService.js.)
export function tidyNowAndThen(now = Date.now()) {
  if (now - lastCheck < CHECK_EVERY_MS) return;
  lastCheck = now;
  trimCache().catch((err) => log.warn('scryfall_cache_tidy_failed', { message: err.message }));
}

// key:    what is being asked for ("card:set/lea/1")
// kind:   a short label for the sort of answer ("card")
// ttlMs:  how long the answer counts as fresh
// load:   a function that asks Scryfall and returns the (trimmed) answer
// Returns { data, stale } where stale is true for an old answer used
// because Scryfall couldn't be asked.
export async function cachedLookup({ key, kind, ttlMs, load, now = () => Date.now() }) {
  let saved = await getAnswer(key);
  if (saved?.kind === MISSING) {
    // Scryfall said "not found" less than an hour ago: say the same, without asking again
    if (saved.expiresAt.getTime() > now()) throw new ScryfallError(404, saved.data?.message || 'Not found');
    // An old "not found" is no answer at all: ask afresh, and never hand it out as an old copy
    saved = null;
  }
  if (saved && saved.expiresAt.getTime() > now()) {
    return { data: saved.data, stale: false };
  }

  // Someone is already fetching this: wait for their answer
  if (running.has(key)) return running.get(key);

  const lookup = (async () => {
    try {
      const data = await load();
      const when = now();
      await saveAnswer({
        key,
        kind,
        data,
        fetchedAt: new Date(when),
        expiresAt: new Date(when + ttlMs),
        deleteAt: new Date(when + ttlMs + KEEP_OLD_MS),
      });
      tidyNowAndThen(Date.now());
      return { data, stale: false };
    } catch (err) {
      // Scryfall said "not found" (404) or "bad request": that IS the
      // answer, an old copy would be wrong. For "can't reach it", "busy"
      // or "had a problem", an old copy is better than nothing.
      const trouble = !err.status || err.status === 429 || err.status >= 500;
      if (saved && trouble) return { data: saved.data, stale: true };
      // "Not found": remember it for an hour (see the top of this file). The row deletes itself after that.
      // If it can't be written, never mind: the person still gets their "not found".
      if (err.status === 404) {
        const when = now();
        await saveAnswer(
          { key, kind: MISSING, data: { message: err.message }, fetchedAt: new Date(when), expiresAt: new Date(when + MISSING_MS), deleteAt: new Date(when + MISSING_MS) },
        ).catch(() => {});
      }
      throw err;
    }
  })();

  running.set(key, lookup);
  try {
    return await lookup;
  } finally {
    running.delete(key);
  }
}
