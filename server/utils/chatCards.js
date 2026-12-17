/* =====================================================================
   LOOKING A CARD UP BY NAME, FOR THE CHAT DOOR'S EDIT TOOLS
   When a chat assistant adds "Sol Ring" to a deck, the server has to find
   the real card: its exact name, a printing, its picture, cost and type.
   This asks the same Scryfall service the app uses (utils/scryfallService.js),
   so the answer comes from the notebook when it is there and the one polite
   line to Scryfall is shared with everybody.
   The printing is always a paper one, with a price when there is one
   (utils/chatPrintChoice.js).
   byName(name) gives the card, or null when there is no such card (or the
   name fits several). It throws only when Scryfall can't be reached.
   The tests hand in a pretend lookup with use().
   ===================================================================== */

import { ScryfallError, scryfall } from './scryfallClient.js';
import { createScryfallService } from './scryfallService.js';
import { goodAsItIs, pickPaperPrint } from './chatPrintChoice.js';
import { slimCard } from './scryfallSlim.js';
import { plainName } from './localCombos.js';

export function createChatCards(service = createScryfallService(scryfall), client = scryfall) {
  let pretend = null;
  // Printings already chosen, so asking for the same card again doesn't ask Scryfall again (for an hour)
  const chosen = new Map();

  // Swap a printing that isn't a priced paper one for the best paper printing of the same card.
  // "noPaper" marks a card that was never printed.
  async function paper(card) {
    if (goodAsItIs(card)) return card;
    const kept = chosen.get(card.name);
    if (kept && Date.now() - kept.at < 60 * 60 * 1000) return kept.card;
    let prints = [];
    try {
      prints = (await client.get(`/cards/search?unique=prints&order=usd&dir=asc&q=${encodeURIComponent(`!"${card.name}" game:paper`)}`)).data;
    } catch (err) {
      if (!(err instanceof ScryfallError && err.status === 404)) throw err;
    }
    const best = pickPaperPrint(prints);
    const result = best ? { ...slimCard(best.card), chatFinish: best.finish } : { ...card, noPaper: true };
    chosen.set(card.name, { at: Date.now(), card: result });
    if (chosen.size > 500) chosen.delete(chosen.keys().next().value);
    return result;
  }

  async function byName(name) {
    if (pretend) return pretend(name);
    try {
      return await paper((await service.cardByName('fuzzy', String(name).trim())).data);
    } catch (err) {
      if (err instanceof ScryfallError && err.status === 404) return null;
      throw err;
    }
  }

  // What the deck rules need to know about many cards at once (legality, colors, rules text), asked 75 at a
  // time and kept for an hour. Gives a Map of plain name -> card; a card that isn't found is left out.
  const known = new Map();
  async function facts(names) {
    const found = new Map();
    const wanted = [];
    for (const name of new Set(names)) {
      const key = plainName(name);
      if (pretend) {
        const card = await pretend(name);
        if (card) found.set(key, card);
      } else if (Date.now() - (known.get(key)?.at ?? 0) < 60 * 60 * 1000) found.set(key, known.get(key).card);
      else wanted.push(name);
    }
    for (let start = 0; start < wanted.length; start += 75) {
      const batch = wanted.slice(start, start + 75);
      // (Scryfall knows a two-sided card by its front name here)
      const answer = await client.post('/cards/collection', { identifiers: batch.map((name) => ({ name: name.split(' // ')[0] })) });
      const cards = answer.data.map(slimCard);
      for (const name of batch) {
        const front = plainName(name.split(' // ')[0]);
        const card = cards.find((one) => plainName(one.name.split(' // ')[0]) === front);
        if (!card) continue;
        found.set(plainName(name), card);
        known.set(plainName(name), { at: Date.now(), card });
        if (known.size > 2000) known.delete(known.keys().next().value);
      }
    }
    return found;
  }

  // Does this card match this search? (Used for what may be a commander.) No answer at all means no.
  async function matches(query, name) {
    // (the pretend cards of the tests say so themselves)
    if (pretend) return (await pretend(name))?.cannotCommand !== true;
    try {
      const answer = await client.get(`/cards/search?q=${encodeURIComponent(`(${query}) !"${name.replace(/"/g, '')}"`)}`);
      return answer.data.length > 0;
    } catch (err) {
      if (err instanceof ScryfallError && err.status === 404) return false;
      throw err;
    }
  }

  return { byName, facts, matches, use: (lookup) => { pretend = lookup; }, clear: () => { pretend = null; } };
}

// The one the server uses
export const chatCards = createChatCards();
