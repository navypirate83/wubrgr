/* =====================================================================
   THE CARD FINDER'S PICTURE GRID: WHICH CARDS TO SHOW
   As you type, the Card Finder shows card pictures, A to Z. This file works
   out which cards: first Scryfall's search for names with a word starting
   with what was typed (a page at a time, so it can keep going as you scroll).
   The Filters panel's choices (colors, type, mana value...) are added to that
   search (see cardFilters.ts), and what was typed can be Scryfall's own search
   words ("t:elf", "mv<=3"), which are sent as they are.
   If a plain name search finds nothing (a typo, say) and no filter is on, it
   falls back to the forgiving name search used everywhere else in the app and
   shows the cards for the closest names instead.
   Plain TypeScript with no React in it.
   ===================================================================== */

import {
  autocomplete, loadCardsAsked, searchCardsPage, type ScryfallCard,
} from './scryfall';
import { fuzzySearch, scryfallWordQuery, type NameEntry } from './nameSearch';
import { looksLikeSearchSyntax } from './cardFilters';

// How many of the closest names to show when nothing matched exactly
const CLOSEST_COUNT = 40;

// One page of the grid. "closest" is true when these are the closest names
// rather than exact matches. "total" is how many cards the whole search found.
export type GridPage = { cards: ScryfallCard[]; hasMore: boolean; closest: boolean; total: number };

// The whole Scryfall search for what's typed plus the filters' search ("" when there's nothing
// to search for). Typed Scryfall search words are used as they are; anything else is a name search.
export function gridQuery(text: string, filters: string): string {
  const typed = text.trim();
  const name = !typed ? '' : looksLikeSearchSyntax(typed) ? typed : scryfallWordQuery(typed);
  return [name, filters].filter(Boolean).join(' ');
}

// Load one page of cards for what's typed and the filters. "names" is the full list of card
// names (missing until it has downloaded, then Scryfall's own suggestions are used for the
// "closest" fallback).
export async function loadGridPage(text: string, page: number, names: NameEntry[] | undefined, filters = ''): Promise<GridPage> {
  const found = await searchCardsPage(gridQuery(text, filters), page);
  const plainName = text.trim() !== '' && !filters && !looksLikeSearchSyntax(text.trim());
  if (found.cards.length > 0 || page > 1 || !plainName) return { ...found, closest: false };

  // Nothing matched: the cards for the closest names, closest first
  const closeNames = names ? fuzzySearch(names, text) : await autocomplete(text);
  const cards = (await loadCardsAsked(closeNames.slice(0, CLOSEST_COUNT).map((name) => ({ name }))))
    .filter((card): card is ScryfallCard => card !== null);
  return { cards, hasMore: false, closest: cards.length > 0, total: cards.length };
}
