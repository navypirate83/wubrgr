/* =====================================================================
   THE COMMANDER SPELLBOOK CLIENT (finds two-card combos in a deck)
   Commander Spellbook (commanderspellbook.com) keeps a big list of combos.
   Its public API takes a decklist and answers with the combos the deck
   can already make. We keep to the rules it asks of everyone who uses it:
     - sparse requests: ONE request per deck check, and the answer is
       remembered for a few hours, so opening the same deck again asks
       nobody (two people asking about the same deck at once share one request)
     - a User-Agent that names us
     - OUR OWN SPEED LIMIT, kept below the one they ask for. They say "80
       requests a minute should be a safe rate" but don't publish the real
       limit, and when we once asked them far fewer times than that their
       front door answered 429 for about ten minutes. So we send at most
       30 a minute in total (everybody together), at least 1.5 seconds apart,
       and a check that would go over simply isn't sent (the person is
       told it's busy). Nobody gets to the point of a 429.
     - if a 429 ("slow down") comes anyway, we stop asking for 5 minutes
       (or what they ask for, if longer), doubling to at most 30 minutes if
       it keeps happening, and go back to normal after an answer gets through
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
// Our own speed limit (see the top): the most requests in a minute, all people together, and the least gap between two
const MAX_PER_MINUTE = 30;
const MIN_GAP_MS = 1500;
// The most checks allowed to be waiting for their turn at once (more than this and the person is told it's busy)
const MAX_WAITING = 8;
// How long we stop asking after a 429: the first time, and the most it grows to
const PAUSE_MS = 5 * 60 * 1000;
const PAUSE_MAX_MS = 30 * 60 * 1000;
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
export function createSpellbook({ fetchFn = (...args) => fetch(...args), now = () => Date.now(), sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  // Answers already known: key -> { at, combos }
  const known = new Map();
  // After a 429 we don't ask again until this moment, and how long the next pause is
  let pausedUntil = 0;
  let nextPause = PAUSE_MS;
  // When each request of the last minute was sent (for our own speed limit), when the last one was sent, and the
  // line of checks waiting for their turn
  let sentAt = [];
  let lastSent = 0;
  let waiting = 0;
  let turn = Promise.resolve();
  // Checks being asked right now (key -> the answer on its way), so the same deck asked twice shares one request
  const asking = new Map();

  // Wait for our turn to send (one at a time, with a gap), or say the line is too long / the minute is full.
  // Throws a SpellbookError 429 (our own "busy") without asking them anything.
  async function waitForTurn() {
    const minuteAgo = now() - 60000;
    sentAt = sentAt.filter((t) => t > minuteAgo);
    if (sentAt.length + waiting >= MAX_PER_MINUTE || waiting >= MAX_WAITING) {
      throw new SpellbookError(429, 'Busy (our own limit)', 10);
    }
    waiting += 1;
    const mine = turn.then(async () => {
      const gap = lastSent + MIN_GAP_MS - now();
      if (gap > 0) await sleep(gap);
      lastSent = now();
      sentAt.push(lastSent);
    });
    turn = mine.catch(() => {});
    try { await mine; } finally { waiting -= 1; }
  }

  // The two-card combos in a deck. commanders and cards are lists of card names ("cards" may repeat a name for copies).
  async function twoCardCombos(commanders, cards) {
    const key = JSON.stringify([[...new Set(commanders)].sort(), [...new Set(cards)].sort()]);
    if (asking.has(key)) return asking.get(key);
    const answer = ask(commanders, cards, key).finally(() => asking.delete(key));
    asking.set(key, answer);
    return answer;
  }

  // The real work of one check: the remembered answer, or (after our own speed limit and the 429 pause) a request to them
  async function ask(commanders, cards, key) {
    const names = [...new Set(cards)].sort();
    const have = known.get(key);
    if (have && now() - have.at < REMEMBER_MS) return { combos: have.combos, stale: false };

    // Paused after a 429: use an older answer if there is one, otherwise say so
    if (now() < pausedUntil) {
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(429, 'Paused', Math.ceil((pausedUntil - now()) / 1000));
    }

    // Our own speed limit: wait for our turn (or be told it's busy without asking them)
    try { await waitForTurn(); } catch (err) {
      if (have) return { combos: have.combos, stale: true };
      throw err;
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
      // Stop asking: what they ask for if that's longer than our own pause, which doubles if it keeps happening
      const wait = Math.max(Number(reply.headers?.get?.('retry-after')) * 1000 || 0, nextPause);
      pausedUntil = now() + wait;
      nextPause = Math.min(nextPause * 2, PAUSE_MAX_MS);
      if (have) return { combos: have.combos, stale: true };
      throw new SpellbookError(429, 'Commander Spellbook asked us to slow down', Math.ceil(wait / 1000));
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

    // An answer got through: the next pause (if ever needed) starts small again
    nextPause = PAUSE_MS;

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
