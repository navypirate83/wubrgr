/* =====================================================================
   THE COMMANDER SPELLBOOK CLIENT (finds two-card combos in a deck)
   Commander Spellbook (commanderspellbook.com) keeps a big list of combos.
   Its public API takes a decklist and answers with the combos the deck
   can already make. We keep to the rules it asks of everyone who uses it:
     - sparse requests: ONE request per deck check, and the answer is
       remembered for a few hours, so opening the same deck again asks
       nobody
     - a User-Agent that names us
     - a 429 ("slow down") is respected: we stop asking for a while
     - never ask for the whole database (we only send one deck)
     - only ever call backend.commanderspellbook.com, so nobody can trick
       the server into fetching some other website
   Only TWO-CARD combos are kept (exactly two cards, nothing else they need
   to have), because that is what Commander Brackets 1 to 3 forbid.
   Plain JavaScript with no database in it, so it can be tested alone.
   ===================================================================== */

// Who we are, so Commander Spellbook can contact us if we ever misbehave
const USER_AGENT = 'WUBRGr/1.0 (+https://github.com/navypirate83/wubrgr)';
const ADDRESS = 'https://backend.commanderspellbook.com/find-my-combos';
// How long an answer is remembered, and how many answers are kept
const REMEMBER_MS = 6 * 60 * 60 * 1000;
const REMEMBER_MAX = 200;
// How long to wait for them, and the most combos we pass on
const TIMEOUT_MS = 15000;
const MAX_COMBOS = 25;

// A problem talking to Commander Spellbook.
//  - status: their number (429 slow down...), or 0 when there was no reply at all
//  - retryAfterSeconds: only for 429, how long we're pausing for
export class SpellbookError extends Error {
  constructor(status, message, retryAfterSeconds) {
    super(message);
    this.name = 'SpellbookError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// What we keep of one of their combos: its id, its two cards and what it does
function trimCombo(variant) {
  return {
    id: String(variant.id),
    cards: variant.uses.map((use) => String(use.card?.name ?? '')).sort((a, b) => a.localeCompare(b)),
    produces: (variant.produces ?? []).map((p) => String(p.feature?.name ?? '')).filter(Boolean).slice(0, 4),
    popularity: Number(variant.popularity) || 0,
  };
}

// Makes a client. The options exist so the tests can fake the internet and the clock.
export function createSpellbook({ fetchFn = (...args) => fetch(...args), now = () => Date.now() } = {}) {
  // Answers already known: key -> { at, combos }
  const known = new Map();
  // After a 429 we don't ask again until this moment
  let pausedUntil = 0;

  // The two-card combos in a deck. commanders and cards are lists of card names ("cards" may repeat a name for copies).
  async function twoCardCombos(commanders, cards) {
    const names = [...new Set(cards)].sort();
    const key = JSON.stringify([[...new Set(commanders)].sort(), names]);
    const have = known.get(key);
    if (have && now() - have.at < REMEMBER_MS) return { combos: have.combos, stale: false };

    // Paused after a 429: use an older answer if there is one, otherwise say so
    if (now() < pausedUntil) {
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(429, 'Paused', Math.ceil((pausedUntil - now()) / 1000));
    }

    let reply;
    try {
      reply = await fetchFn(ADDRESS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': USER_AGENT },
        body: JSON.stringify({
          commanders: [...new Set(commanders)].map((card) => ({ card, quantity: 1 })),
          main: names.map((card) => ({ card, quantity: 1 })),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(0, 'Could not reach Commander Spellbook');
    }
    if (reply.status === 429) {
      const wait = Number(reply.headers?.get?.('retry-after')) || 60;
      pausedUntil = now() + wait * 1000;
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(429, 'Commander Spellbook asked us to slow down', wait);
    }
    if (!reply.ok) {
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(reply.status, `Commander Spellbook answered ${reply.status}`);
    }
    let data;
    try { data = await reply.json(); } catch {
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(0, 'Commander Spellbook sent something we could not read');
    }

    // Keep only the combos of exactly two cards that need nothing else, are checked (status OK) and aren't spoilers
    const included = Array.isArray(data?.results?.included) ? data.results.included : [];
    const combos = included
      .filter((v) => Array.isArray(v?.uses) && v.uses.length === 2 && (v.requires ?? []).length === 0 && v.status === 'OK' && v.spoiler !== true)
      .map(trimCombo)
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, MAX_COMBOS);

    // Remember it (dropping the oldest when the notebook is full)
    if (known.size >= REMEMBER_MAX) known.delete(known.keys().next().value);
    known.set(key, { at: now(), combos });
    return { combos, stale: false };
  }

  return { twoCardCombos };
}
