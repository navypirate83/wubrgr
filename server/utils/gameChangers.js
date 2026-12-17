/* =====================================================================
   THE GAME CHANGERS LIST, ON THE SERVER
   Commander Brackets name a short list of powerful cards, the "Game
   Changers". Scryfall keeps the current list ("is:gamechanger"), and the app
   reads it from there; so does the server, for the chat door's bracket check.
   - Asked through our one polite Scryfall client, kept in memory for a week.
   - If Scryfall can't be reached, the older copy is used; with none at all,
     the bracket check says so instead of guessing.
   - A two-faced card is known by its whole name and by each half, like the app.
   ===================================================================== */

import { scryfall } from './scryfallClient.js';
import { nameKeys } from './localCombos.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// The list is about 60 cards, so a few pages at most
const MAX_PAGES = 5;

// Makes the list. The options exist so the tests can fake Scryfall and the clock.
export function createGameChangers({ client = scryfall, now = () => Date.now() } = {}) {
  let names = null;
  let at = 0;
  let asking = null;

  // Start using these card names (each also known by either half)
  function use(list) {
    names = new Set(list.flatMap(nameKeys));
    at = now();
  }

  async function fetchNames() {
    const found = [];
    let next = `/cards/search?q=${encodeURIComponent('is:gamechanger')}`;
    for (let page = 0; next && page < MAX_PAGES; page += 1) {
      const answer = await client.get(next);
      found.push(...(answer?.data ?? []).map((card) => card.name));
      next = answer?.has_more ? answer.next_page : undefined;
    }
    // An empty answer is not believed (it would say no deck has any)
    if (found.length === 0) throw new Error('No Game Changers came back');
    return found;
  }

  // Gives a function that says whether a card name is a Game Changer. Throws only if there is no list at all.
  async function check() {
    if (!names || now() - at >= WEEK_MS) {
      asking ??= fetchNames().then(use).finally(() => { asking = null; });
      try { await asking; } catch (err) { if (!names) throw err; }
    }
    return (name) => nameKeys(name).some((key) => names.has(key));
  }

  return { check, use, clear: () => { names = null; at = 0; } };
}

// The one the server uses
export const gameChangerList = createGameChangers();
