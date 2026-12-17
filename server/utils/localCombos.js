/* =====================================================================
   THE LOCAL COMBO CHECK (two-card combos, no calls to Commander Spellbook)
   Every day a job on GitHub makes a small list of Commander Spellbook's
   two-card combos (see scripts/combos/build-combos.mjs) and publishes it on the
   website. This file downloads that list, remembers it, and answers "which
   two-card combos does this deck have?" by itself, so checking a deck asks
   Commander Spellbook nothing at all.
   - The list is downloaded when the server starts and again every 6 hours. If a
     download fails, the last good list is kept.
   - It gives its answer in the same shape as utils/spellbook.js (so the combo
     route and the chat door can use either), plus the date the list was made.
   - Matching: a deck card matches a combo card by its name, ignoring capitals,
     accents and curly quotes. A two-faced or adventure card is known by its whole
     name ("Front // Back") and by each half, so a deck that has either way of
     writing it still matches.
   - A combo marked "must be the commander" counts only when that card is one of
     the deck's commanders.
   - The answer is the most popular combos first, at most 25 (like the website's).
   Plain JavaScript with no database, so it can be tested alone.
   ===================================================================== */

import { looksRight } from './comboFile.js';
import log from './log.js';

// Where the published list lives (set COMBO_LIST_URL to try another, like a file on this computer's own site)
const DEFAULT_URL = 'https://wubrgr.navypirate83.com/combos/two-card.json';
const USER_AGENT = 'WUBRGr/1.0 (+https://github.com/navypirate83/wubrgr)';
// How often the list is downloaded again, and how soon to try again while there is no list at all yet
// (so the first list is picked up within minutes of being published, with no restart)
const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
// The most combos one answer holds (the same as the website-based check)
const MAX_COMBOS = 25;
// The smallest list that is believable (a real one has thousands)
const MIN_COMBOS = 1000;

// A card name written in one plain way: small letters, no accents, straight quotes, single spaces
export function plainName(name) {
  return String(name ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

// All the ways a card can be recognised: its whole name, and each half of a two-faced or adventure card
export function nameKeys(name) {
  const whole = plainName(name);
  const halves = whole.includes(' // ') ? whole.split(' // ').map((half) => half.trim()).filter(Boolean) : [];
  return [whole, ...halves];
}

// Makes a local combo check. The options exist so the tests can fake the internet and the clock.
export function createLocalCombos({ fetchFn = fetch, url = process.env.COMBO_LIST_URL || DEFAULT_URL, now = () => Date.now() } = {}) {
  // The list in use: null until one has been loaded
  let list = null;
  // Which combos each card name appears in: plain name -> list of positions in list.combos
  let index = new Map();
  let loadedAt = 0;
  let lastProblem = '';
  let timer = null;

  // Start using a list (already read and checked)
  function use(next) {
    const found = new Map();
    next.combos.forEach((combo, position) => {
      for (const name of combo.cards) {
        for (const key of nameKeys(name)) {
          if (!found.has(key)) found.set(key, []);
          found.get(key).push(position);
        }
      }
    });
    list = next;
    index = found;
    loadedAt = now();
  }

  // Download the list. Keeps the old one (and says why in the log) if this goes wrong.
  async function load() {
    try {
      const reply = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(60 * 1000) });
      if (!reply.ok) throw new Error(`answered ${reply.status}`);
      const next = await reply.json();
      if (!looksRight(next, MIN_COMBOS)) throw new Error('the list does not look right');
      use(next);
      lastProblem = '';
      return true;
    } catch (err) {
      lastProblem = String(err?.message ?? err).slice(0, 120);
      log.warn('combo_list_not_loaded', { problem: lastProblem, keptOld: list !== null });
      return false;
    }
  }

  // Load now (without waiting for it), then keep the list fresh: again in 6 hours, or in 10 minutes while there is
  // no list at all yet. The timer never keeps the server alive on its own.
  function start() {
    stop();
    const again = () => {
      timer = setTimeout(async () => {
        await load();
        again();
      }, list ? REFRESH_MS : RETRY_MS);
      timer.unref?.();
    };
    load().then(again);
  }
  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  // Is there a list to answer from?
  const ready = () => list !== null;

  // About the list in use, for the admin Health page and for answers: null when there is none
  function info() {
    if (!list) return null;
    return { count: list.count, madeAt: list.madeAt, sourceVersion: list.sourceVersion, loadedAt: new Date(loadedAt).toISOString() };
  }

  // The two-card combos in a deck. commanders and cards are lists of card names ("cards" includes the
  // commanders, like the website-based check, and may repeat a name). Throws if no list is loaded yet.
  async function twoCardCombos(commanders, cards) {
    if (!list) throw new LocalComboError('The combo list has not loaded yet');
    const deck = new Set(cards.flatMap(nameKeys));
    const chosen = new Set(commanders.flatMap(nameKeys));
    const has = (keys, name) => nameKeys(name).some((key) => keys.has(key));
    // Only combos that mention a card of the deck can match, so look those up first
    const candidates = new Set();
    for (const key of deck) for (const position of index.get(key) ?? []) candidates.add(position);
    const found = [];
    for (const position of candidates) {
      const combo = list.combos[position];
      if (!combo.cards.every((name) => has(deck, name))) continue;
      if ((combo.commander ?? []).some((name) => !has(chosen, name))) continue;
      found.push({ id: combo.id, cards: combo.cards, produces: combo.produces, popularity: combo.popularity });
    }
    found.sort((a, b) => b.popularity - a.popularity || a.id.localeCompare(b.id));
    return { combos: found.slice(0, MAX_COMBOS), stale: false, madeAt: list.madeAt };
  }

  return { load, use, start, stop, ready, info, twoCardCombos, get problem() { return lastProblem; } };
}

// Said when there is no list yet (the callers turn it into a plain sentence)
export class LocalComboError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LocalComboError';
  }
}

// The one the server uses (shared, so the combo route, the chat door and the Health page see the same list)
export const localCombos = createLocalCombos();
