/* =====================================================================
   WHICH PRINTING THE CHAT DOOR PUTS IN A DECK, AND WHETHER THE CARD MAY GO IN
   Asked for a card by name, Scryfall can hand back a printing that only
   exists on a computer game (Magic Online or Arena). That card has no paper
   price, and nobody can sleeve it. So the chat door only uses paper
   printings, prefers one that has a price, and refuses cards that are banned
   (or not legal at all) in the deck's format.
   Plain JavaScript with no database and no internet, so it can be tested alone.
   ===================================================================== */

// Paper sets whose cards can't be played in a tournament: gold-bordered World Championship decks,
// Collectors' Edition and the 30th Anniversary proxies
const KEEPSAKE_SETS = new Set(['30a', 'ced', 'cei', 'ptc', 'wc97', 'wc98', 'wc99', 'wc00', 'wc01', 'wc02', 'wc03', 'wc04']);

// A real, playable, printed card
export function isPaperPrint(card) {
  if (card.digital === true || card.oversized === true) return false;
  if (Array.isArray(card.games) && !card.games.includes('paper')) return false;
  return card.set_type !== 'memorabilia' && card.border_color !== 'gold' && !KEEPSAKE_SETS.has(String(card.set ?? '').toLowerCase());
}

// The printing Scryfall gave is good as it is when it has an ordinary (not foil) price and isn't a keepsake.
// A digital printing never has a dollar price, so it never passes.
export function goodAsItIs(card) {
  return Boolean(card.prices?.usd) && isPaperPrint(card);
}

// The best of a card's printings (handed in cheapest first): the cheapest ordinary copy with a price, else the
// cheapest foil, else etched, else any paper printing. Gives { card, finish } or null when it was never printed.
export function pickPaperPrint(prints) {
  const paper = prints.filter(isPaperPrint);
  const cheapest = (name) => paper
    .filter((card) => Number(card.prices?.[name]) > 0)
    .sort((a, b) => Number(a.prices[name]) - Number(b.prices[name]))[0];
  for (const [name, finish] of [['usd', 'nonfoil'], ['usd_foil', 'foil'], ['usd_etched', 'etched']]) {
    const found = cheapest(name);
    if (found) return { card: found, finish };
  }
  const any = paper[0];
  if (!any) return null;
  const finishes = any.finishes ?? [];
  return { card: any, finish: finishes.includes('nonfoil') || finishes.length === 0 ? 'nonfoil' : finishes.includes('foil') ? 'foil' : 'etched' };
}

// Why this card may not go into a deck of this format, or null. "adding" and "inDeck" are copy counts.
// A format Scryfall doesn't list (a made-up or casual one) has no banned list.
export function legalRefusal(print, format, adding = 1, inDeck = 0) {
  if (print.noPaper) return 'was never printed on paper (it only exists online), so it can\'t go in a deck';
  const status = print.legalities?.[format];
  if (status === 'banned') return `is banned in ${format}`;
  if (status === 'not_legal') return `is not legal in ${format}`;
  // Vintage "restricted" means one copy (in Pauper Commander the same word means "commander only")
  if (status === 'restricted' && format === 'vintage' && inDeck + adding > 1) return 'is restricted in vintage (one copy only)';
  return null;
}
