/* =====================================================================
   RULES SHARED BY BINDERS, DECKS AND THE INPUT CHECKS
   The values that more than one file needs: the cover colors a binder may
   have, the symbols it may carry, and the formats a deck may be built for.
   (They used to live in the MongoDB model files.)
   ===================================================================== */

// The cover colors the app offers (anything else must be a "#rrggbb" code)
export const COVER_NAMES = ['white', 'blue', 'black', 'red', 'green', 'gold', 'gray', 'purple', 'orange'];

// Is this a good cover: a color name, or a code like "#3a7bd5"?
export function isGoodCover(value) {
  return COVER_NAMES.includes(value) || /^#[0-9a-fA-F]{6}$/.test(value);
}

// The symbols a cover can have: a mana symbol ("U", "WB") or a set's symbol
// ("set:mh3": "set:" and the set's lowercase code). One rule, shared by
// the database table, the checks in utils/validate.js and the .csv import.
export const COVER_SYMBOL_PATTERN = /^([A-Z]{1,2}|set:[a-z0-9]{2,8})$/;

// The formats a deck can be built for: the same codes as Scryfall's card
// "legalities" and the app's own list (src/lib/deckFormats.ts). Paper
// formats only.
export const DECK_FORMAT_CODES = [
  'commander', 'oathbreaker', 'duel', 'paupercommander', 'predh', 'tlr',
  'standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'penny', 'premodern', 'oldschool', 'future',
];
