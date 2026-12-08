/* =====================================================================
   CARD SPOTS: WHERE A CARD COMES IN A BINDER'S ORDER
   A binder has no pages to look at any more, but every card is still
   saved under a short name like "3-5", its "spot". The spot does two
   jobs: it tells one card from another, and it keeps the cards in order
   ("2-1" comes after "1-16").
   The two numbers are the old page and pocket. They are kept because
   phones with an older copy of the app, the account on the server and
   .csv files all still read them. So the second number must never be
   bigger than "perPage" (see pageLayout.ts): an older app would not
   find a pocket for that card.
   A binder never runs out of spots.
   Plain TypeScript with no React in it, and no links to the rest of the
   app, so it can be tested on its own (node --test src/lib/cardSpots.test.ts).
   ===================================================================== */

// The name of the spot at this place in the order (0 is the very first)
export function spotAt(place: number, perPage: number): string {
  return `${Math.floor(place / perPage) + 1}-${(place % perPage) + 1}`;
}

// The first spot with no card in it: a gap left by a removed card, or else just past the last card
export function nextFreeSpot(cards: Record<string, unknown>, perPage: number): string {
  let place = 0;
  while (cards[spotAt(place, perPage)]) place++;
  return spotAt(place, perPage);
}

// The highest first number ("page") among the cards, or 0 when there are none. Saved with the
// binder, because an older app needs it to find room without writing over a card.
export function highestPage(cards: Record<string, unknown>): number {
  let highest = 0;
  for (const key of Object.keys(cards)) highest = Math.max(highest, Number(key.split('-')[0]) || 0);
  return highest;
}

// The highest second number ("pocket") among the cards, or 0 when there are none
function highestPocket(cards: Record<string, unknown>): number {
  let highest = 0;
  for (const key of Object.keys(cards)) highest = Math.max(highest, Number(key.split('-')[1]) || 0);
  return highest;
}

// The same cards in the same order, with spots counted in "toPerPage" instead of "fromPerPage".
// For example, going from 16 to 9, "1-12" (the 12th spot) becomes "2-3" (9 + 3). No card is ever
// left out: a spot bigger than "fromPerPage" just makes the counting wider.
export function renumberSpots<T>(cards: Record<string, T>, fromPerPage: number, toPerPage: number): Record<string, T> {
  if (fromPerPage === toPerPage) return cards;
  const wide = Math.max(fromPerPage, highestPocket(cards));
  const moved: Record<string, T> = {};
  for (const [key, card] of Object.entries(cards)) {
    const [page, pocket] = key.split('-').map(Number);
    // A name that isn't a spot is left exactly as it is (it can't clash with a real one)
    if (!(page >= 1 && pocket >= 1)) { moved[key] = card; continue; }
    moved[spotAt((page - 1) * wide + (pocket - 1), toPerPage)] = card;
  }
  return moved;
}

// The cards ready to send to the account: unchanged when every second number is small enough,
// otherwise renumbered (same order) so that it is.
export function fitSpots<T>(cards: Record<string, T>, perPage: number): Record<string, T> {
  const highest = highestPocket(cards);
  return highest <= perPage ? cards : renumberSpots(cards, highest, perPage);
}
