/* =====================================================================
   THE ORDER OF THE DECKS ON A PRISM SET'S DECKS TAB
   The ways to sort are listed in shelfSort.ts ("prismdecks"):
     - slot:   by the slot each deck has (decks not in the set have none,
               so they stay in the Decks page's order)
     - name:   A to Z, or Z to A
     - page:   the order you set on the Decks page
     - common: most cards in common with the decks in the set first
   Plain TypeScript with no React in it.
   ===================================================================== */

import { skipsCopyWarning } from './deckFormats.ts';
import { byName } from './shelfSort.ts';

// What the order needs to know about a deck: "cards" is the names of the
// cards it plays (any capitals; the sideboard and maybe board left out)
export type SortableDeck = { id: string; name: string; cards: string[] };

// A deck's card names, each once, without the basic lands (nearly every deck
// of a color runs them, so they would say nothing about two decks)
const ownNames = (deck: SortableDeck): Set<string> =>
  new Set(deck.cards.map((name) => name.trim().toLowerCase()).filter((name) => !skipsCopyWarning(name)));

// For every deck: how many of its cards are also in a deck of the set
// (a deck in the set is compared with the OTHER decks in it)
export function commonCounts(decks: SortableDeck[], inSet: Set<string>): Map<string, number> {
  const members = decks.filter((deck) => inSet.has(deck.id)).map((deck) => ({ id: deck.id, names: ownNames(deck) }));
  return new Map(decks.map((deck) => {
    const others = members.filter((m) => m.id !== deck.id);
    const shared = [...ownNames(deck)].filter((name) => others.some((m) => m.names.has(name)));
    return [deck.id, shared.length];
  }));
}

// One group of decks (given in the Decks page's order) put in the chosen order
export function orderPrismDecks<T extends { id: string; name: string }>(
  group: T[],
  { sort, reversed }: { sort: string; reversed: boolean },
  slotOf: (id: string) => number | undefined,
  common: Map<string, number>,
): T[] {
  // The Decks page's own order: nothing to move
  if (sort === 'page') return group;
  const flip = reversed ? -1 : 1;
  return [...group].sort((a, b) => {
    if (sort === 'name') return flip * byName(a, b);
    // Equal counts stay A to Z whichever way round the counting goes
    if (sort === 'common') return flip * ((common.get(b.id) ?? 0) - (common.get(a.id) ?? 0)) || byName(a, b);
    // By slot: decks without one keep the order they came in
    return (slotOf(a.id) ?? 99) - (slotOf(b.id) ?? 99);
  });
}
