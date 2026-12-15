/* =====================================================================
   THE COMBO CHECK'S REQUEST (what is sent about a deck)
   Plain TypeScript with no imports, so it can be checked on its own
   (see combos.ts for the part that asks the server).
   ===================================================================== */

// What the server wants: the commander(s), and the other cards of the main deck. The sideboard and the maybe board
// are left out (they aren't in the deck), and so is a card's number of copies (a combo needs one of each).
export function comboRequest(cards: { name: string; zone?: string }[]): { commanders: string[]; cards: string[] } {
  const commanders = [...new Set(cards.filter((c) => c.zone === 'command').map((c) => c.name))];
  const main = [...new Set(cards.filter((c) => c.zone === undefined || c.zone === 'main').map((c) => c.name))];
  return { commanders, cards: [...main, ...commanders] };
}

