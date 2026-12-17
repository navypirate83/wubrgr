/* =====================================================================
   SERVICE CHECKS (for the admin Health page's "Services" list)
   The app leans on a few outside things: the database, Scryfall (card
   search and card pictures) and file storage. This file asks each one a
   tiny question and reports how it answered:
     ok    = answered quickly
     slow  = answered, but slower than expected (amber)
     down  = no answer, or an error (red)
     busy  = answered, but refused us for now (a 429, "too many requests"): amber
     off   = not set up on this server (grey), for example file storage on a test copy
   Rules it follows:
   - Every check has a time limit, so one stuck service can't hang the page.
   - Checks never write anything and never carry anything private.
   - The answer is kept for one minute, so pressing refresh again and again
     can't hammer Scryfall or wake the database over and over.
   - Commander Spellbook (the combo check) is an OPTIONAL service: it is shown, but never counts towards
     "overall", so its long outages can't turn the hourly GitHub watcher red. A 429 shows as "busy".
   - Error text shown to the admin is short and never holds a secret
     (only the kind of problem, such as "timed out" or "answered 503").
   ===================================================================== */

import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { aiBucket, openFile, storageIsConfigured } from './r2.js';
import { spellbook } from './spellbook.js';
import { localCombos } from './localCombos.js';

// How long one check may take before we call it "down" (milliseconds)
const TIME_LIMIT_MS = 8000;
// How slow still counts as fine; slower than this shows amber
const SLOW_MS = { database: 1500, scryfallSearch: 2000, scryfallPictures: 2000, fileStorage: 2000, spellbook: 3000, comboList: 1000 };
// The daily combo list is shown as a problem once it is this old (the daily job has probably been failing)
const COMBO_LIST_STALE_MS = 3 * 24 * 60 * 60 * 1000;
// Who we are, so Scryfall can contact us if we ever misbehave (same as the card lookups use)
const USER_AGENT = 'WUBRGr/1.0 (+https://github.com/navypirate83/wubrgr)';

// The names shown on the Health page, in the order they appear
export const SERVICE_LABELS = {
  database: 'Database',
  scryfallSearch: 'Scryfall search',
  scryfallPictures: 'Scryfall pictures',
  fileStorage: 'Picture and AI file storage',
  spellbook: 'Commander Spellbook (combos)',
  comboList: 'Daily combo list',
};
// Services the app can live without: shown, but left out of the "overall" answer
const OPTIONAL_SERVICES = new Set(['spellbook', 'comboList']);

// Run one check and turn the result into { id, label, status, ms, detail }.
// "work" is a function that does the asking; it throws if the service is broken.
async function timed(id, work, now = () => Date.now()) {
  const started = now();
  try {
    const detail = await Promise.race([
      work(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), TIME_LIMIT_MS).unref?.()),
    ]);
    const ms = now() - started;
    const status = ms > SLOW_MS[id] ? 'slow' : 'ok';
    return { id, label: SERVICE_LABELS[id], status, ms, detail: detail ?? null };
  } catch (err) {
    // Only the kind of problem, never the full error (it could hold an address)
    if (err instanceof Busy) return { id, label: SERVICE_LABELS[id], status: 'busy', ms: now() - started, detail: err.message };
    if (err instanceof NotSetUp) return { id, label: SERVICE_LABELS[id], status: 'off', ms: 0, detail: 'not set up on this server' };
    const message = typeof err?.message === 'string' ? err.message.slice(0, 80) : 'failed';
    return { id, label: SERVICE_LABELS[id], status: 'down', ms: now() - started, detail: message };
  }
}

// Thrown by a check when its service is simply not switched on here (so it shows "off", not "down")
export class NotSetUp extends Error {}
// Thrown by a check when the service answered but is refusing us for now (a 429), so it shows "busy", not "down"
export class Busy extends Error {}

// The real questions. They are passed in (see "defaultAsks") so the tests can pretend a service is broken.
export const defaultAsks = {
  // The database: a question with no table in it
  database: async () => {
    await db().execute(sql`select 1`);
  },
  // Scryfall's search: look one well-known card up by exact name. Returns the card's picture address
  // so the picture check below can use it, without needing a hard-coded address.
  scryfallSearch: async () => {
    const res = await fetch('https://api.scryfall.com/cards/named?exact=Lightning%20Bolt', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const card = await res.json();
    return card?.image_uris?.small ?? null;
  },
  // Scryfall's picture host: ask for just the headers of one small card picture
  scryfallPictures: async (pictureAddress) => {
    if (!pictureAddress) throw new Error('no picture address to test');
    // (Scryfall refuses requests that say nothing about who is asking, so the same name tag goes along)
    const res = await fetch(pictureAddress, {
      method: 'HEAD',
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    if (!res.ok) throw new Error(`answered ${res.status}`);
  },
  // File storage (Cloudflare R2): ask for a file that is not there. "Not found" is the HEALTHY answer
  // (storage is reachable and our key works); only a real error counts as down.
  fileStorage: async () => {
    if (!storageIsConfigured()) throw new NotSetUp();
    await openFile(aiBucket(), 'health-check-does-not-exist');
  },
  // Commander Spellbook: its cheap front page, only when we are not paused after a 429 (see utils/spellbook.js)
  spellbook: async () => {
    const { status, detail } = await spellbook.health();
    if (status === 'busy') throw new Busy(detail);
    if (status === 'down') throw new Error(detail);
    return detail;
  },
  // The daily two-card combo list this server answers from (see utils/localCombos.js): no question is sent
  // anywhere, it only says what is loaded. Missing, or more than 3 days old, shows as a problem.
  comboList: async () => comboListDetail(localCombos.info()),
};

// The words for the combo list's row (thrown when it is missing or old)
export function comboListDetail(info, now = Date.now()) {
  if (!info) throw new Error('not loaded yet');
  const made = String(info.madeAt ?? '').slice(0, 10);
  const words = `${info.count} combos, made ${made}`;
  const age = now - Date.parse(info.madeAt);
  if (!(age <= COMBO_LIST_STALE_MS)) throw new Error(`${words}: more than 3 days old`);
  return words;
}

// The last answer, and when it was made
let cached = null;
let cachedAt = 0;
const KEEP_MS = 60 * 1000;

// Forget the saved answer (used by the tests)
export function resetServiceChecks() {
  cached = null;
  cachedAt = 0;
}

// Run all the checks (at the same time) and return { checkedAt, overall, services: [...] }.
// "overall" is the worst status of any service: down, then slow, then ok.
export async function serviceReport({ asks = defaultAsks, now = () => Date.now() } = {}) {
  if (cached && now() - cachedAt < KEEP_MS) return cached;

  // The picture check needs the picture address the search check finds, so those two run one after the other
  const searchAndPictures = (async () => {
    let address = null;
    const search = await timed('scryfallSearch', async () => {
      address = await asks.scryfallSearch();
    }, now);
    const pictures = await timed('scryfallPictures', () => asks.scryfallPictures(address), now);
    return [search, pictures];
  })();
  const [database, fileStorage, scryfall, combos, comboList] = await Promise.all([
    timed('database', asks.database, now),
    timed('fileStorage', asks.fileStorage, now),
    searchAndPictures,
    timed('spellbook', asks.spellbook ?? defaultAsks.spellbook, now),
    timed('comboList', asks.comboList ?? defaultAsks.comboList, now),
  ]);

  const services = [database, ...scryfall, fileStorage, combos, comboList];
  // ("off" and "busy" services, and the optional ones, are left out of the overall answer: they are not a problem for us)
  const counted = services.filter((s) => !OPTIONAL_SERVICES.has(s.id));
  const overall = counted.some((s) => s.status === 'down') ? 'down' : counted.some((s) => s.status === 'slow') ? 'slow' : 'ok';
  cached = { checkedAt: new Date(now()).toISOString(), overall, services };
  cachedAt = now();
  return cached;
}
