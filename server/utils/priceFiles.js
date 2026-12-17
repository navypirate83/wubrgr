/* =====================================================================
   THE DAILY PRICE FILES, READ BY THE SERVER
   The website publishes one small price file for each set every day (see
   scripts/prices/build-prices.mjs). The app reads them to show prices; this
   does the same on the server, for the chat door's collection_value tool, so
   no store is asked anything.
   - A set's file is kept for an hour, and only the newest 60 are kept, so a
     collection from hundreds of sets can't fill the server's memory.
   - A file that can't be had is simply "no prices for that set".
   - Set PRICE_FILES_URL to read them from somewhere else (for testing).
   Plain JavaScript with no database, so it can be tested alone.
   ===================================================================== */

const DEFAULT_BASE = 'https://wubrgr.navypirate83.com/prices/';
const USER_AGENT = 'WUBRGr/1.0 (+https://github.com/navypirate83/wubrgr)';
const KEEP_MS = 60 * 60 * 1000;
const MOST_FILES = 60;
// A set code as Scryfall writes it. Anything else is never put into an address.
const SET_SHAPE = /^[a-z0-9]{2,8}$/;

// Makes a reader. The options exist so the tests can fake the internet and the clock.
export function createPriceFiles({ fetchFn = (...args) => fetch(...args), base = process.env.PRICE_FILES_URL || DEFAULT_BASE, now = () => Date.now() } = {}) {
  const kept = new Map(); // set code -> { at, entries: a promise }

  async function ask(name) {
    try {
      const reply = await fetchFn(`${base}${name}`, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      return reply.ok ? await reply.json() : null;
    } catch {
      return null;
    }
  }

  // One set's prices: { printing id: { n, f, e } }, or null when they can't be had
  function set(code) {
    const name = String(code ?? '').toLowerCase();
    if (!SET_SHAPE.test(name)) return Promise.resolve(null);
    const known = kept.get(name);
    if (known && now() - known.at < KEEP_MS) return known.entries;
    const entries = ask(`set-${name}.json`).then((found) => {
      if (!found) kept.delete(name); // asked again next time
      return found;
    });
    kept.delete(name);
    kept.set(name, { at: now(), entries });
    while (kept.size > MOST_FILES) kept.delete(kept.keys().next().value);
    return entries;
  }

  // When today's files were made ("2026-12-17T06:20:04Z"), or null
  async function built() {
    return (await ask('info.json'))?.built ?? null;
  }

  return { set, built, clear: () => kept.clear() };
}

// The one the server uses
export const priceFiles = createPriceFiles();
