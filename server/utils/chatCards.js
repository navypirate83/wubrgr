/* =====================================================================
   LOOKING A CARD UP BY NAME, FOR THE CHAT DOOR'S EDIT TOOLS
   When a chat assistant adds "Sol Ring" to a deck, the server has to find
   the real card: its exact name, a printing, its picture, cost and type.
   This asks the same Scryfall service the app uses (utils/scryfallService.js),
   so the answer comes from the notebook when it is there and the one polite
   line to Scryfall is shared with everybody.
   byName(name) gives the card, or null when there is no such card (or the
   name fits several). It throws only when Scryfall can't be reached.
   The tests hand in a pretend lookup with use().
   ===================================================================== */

import { ScryfallError, scryfall } from './scryfallClient.js';
import { createScryfallService } from './scryfallService.js';

export function createChatCards(service = createScryfallService(scryfall)) {
  let pretend = null;

  async function byName(name) {
    if (pretend) return pretend(name);
    try {
      return (await service.cardByName('fuzzy', String(name).trim())).data;
    } catch (err) {
      if (err instanceof ScryfallError && err.status === 404) return null;
      throw err;
    }
  }

  return { byName, use: (lookup) => { pretend = lookup; }, clear: () => { pretend = null; } };
}

// The one the server uses
export const chatCards = createChatCards();
