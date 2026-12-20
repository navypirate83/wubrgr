/* =====================================================================
   THE CARD BEFORE AND THE CARD AFTER (plain TypeScript)
   When a card's pop-up is open you can swipe to the next card or the
   previous one. "Next" and "previous" mean the order the cards are
   showing in on the page behind it (after sorting and searching).
   This file works that out. The pages give it the list of cards as
   they are shown and the key of the one that is open.
   ===================================================================== */

// The keys of the cards on either side of the open one. A side is
// undefined when there is no card that way (the first or last card),
// so the pop-up simply does nothing for a swipe in that direction.
export type Neighbours = { prev?: string; next?: string };

// Look for the open card in the list and return the keys on each side of it.
// If the open card isn't in the list (a commander, or a card that a search has
// hidden), there are no neighbours, so swiping does nothing.
export function neighbourKeys(entries: { key: string }[], openKey: string | null): Neighbours {
  if (openKey === null) return {};
  const at = entries.findIndex((entry) => entry.key === openKey);
  if (at < 0) return {};
  return {
    prev: at > 0 ? entries[at - 1].key : undefined,
    next: at < entries.length - 1 ? entries[at + 1].key : undefined,
  };
}
