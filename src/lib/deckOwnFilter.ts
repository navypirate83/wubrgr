/* =====================================================================
   THE DECK'S "SHOW" CHOICE: WHICH CARDS TO SHOW, BY WHAT YOU OWN
   A deck marks each card by what is in your binders (see deckOwnership.ts):
     'card'     you own no copy of this card (solid red border)
     'printing' you own the card, but not this printing (dashed red border)
     false      you own it
   The deck's "Show" box uses those marks to hide the cards you do own, so
   only what you still need is left. It only hides cards: nothing in the
   deck changes. Plain TypeScript with no React in it.
   ===================================================================== */

import type { Mark } from './deckOwnership';

// The four choices, in the order the box lists them
export type OwnFilter = 'all' | 'card' | 'printing' | 'both';

export const OWN_FILTERS: { id: OwnFilter; label: string; about: string }[] = [
  { id: 'all', label: 'All cards', about: 'every card in this tab' },
  { id: 'card', label: "Cards I don't own", about: 'no copy in any binder' },
  { id: 'printing', label: "Versions I don't own", about: 'I own the card, not this printing' },
  { id: 'both', label: 'Both', about: 'anything with a red border' },
];

// Does a card with this mark stay in the list for this choice?
export function matchesOwnFilter(mark: Mark, filter: OwnFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'both') return mark !== false;
  return mark === filter;
}

// How many copies each choice would show (the number after its name in the box). "cards" are the lines of a
// list, "markOf" says what to draw on each, and "copiesOf" says how many copies a line holds.
export function ownCounts<T>(cards: T[], markOf: (card: T) => Mark, copiesOf: (card: T) => number): Record<OwnFilter, number> {
  const counts: Record<OwnFilter, number> = { all: 0, card: 0, printing: 0, both: 0 };
  for (const card of cards) {
    const copies = copiesOf(card);
    const mark = markOf(card);
    counts.all += copies;
    if (mark === 'card') counts.card += copies;
    if (mark === 'printing') counts.printing += copies;
    if (mark !== false) counts.both += copies;
  }
  return counts;
}
