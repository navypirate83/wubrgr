/* =====================================================================
   THE CARD FINDER'S FILTERS
   The Card Finder has a Filters panel (colors, card type, mana value,
   rarity, set, format and more). This file holds what those filters are
   and turns them into a search Scryfall understands (Scryfall has its own
   short search language: "t:creature" means "card type is creature",
   "id<=gu" means "color identity is only green and/or blue").
   It also makes the little "chips" shown above the cards (one for each
   filter that is switched on, each with an X to switch it off again).
   Plain TypeScript with no React in it, so it can be tested on its own.
   ===================================================================== */

// The six colors (W white, U blue, B black, R red, G green, C colorless), in the
// usual order
export const FILTER_COLORS = ['W', 'U', 'B', 'R', 'G', 'C'] as const;

// What the picked colors mean: the card's own colors, or its color identity
// (the colors in its cost AND its rules text: who a Commander deck allows)
export type ColorMode = 'colors' | 'identity';
// How the picked colors are matched: the card has all of them (and maybe more),
// has exactly them, or has only them (maybe fewer, maybe colorless)
export type ColorMatch = 'includes' | 'exactly' | 'within';

// The card types on offer, the rarities, and the looks (see the Scryfall words below)
export const FILTER_TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land', 'Battle'] as const;
export const FILTER_RARITIES = ['common', 'uncommon', 'rare', 'mythic'] as const;
export const FILTER_LOOKS = [
  { id: 'foil', label: 'Foil', query: 'is:foil' },
  { id: 'fullart', label: 'Full art', query: 'is:full' },
  { id: 'borderless', label: 'Borderless', query: 'border:borderless' },
  { id: 'showcase', label: 'Showcase', query: 'is:showcase' },
  { id: 'promo', label: 'Promo', query: 'is:promo' },
  { id: 'reprint', label: 'Reprint', query: 'is:reprint' },
] as const;

// The formats the "Legal in" picker offers (Scryfall's own names for them)
export const FILTER_FORMATS = [
  { code: 'standard', name: 'Standard' }, { code: 'pioneer', name: 'Pioneer' }, { code: 'modern', name: 'Modern' },
  { code: 'legacy', name: 'Legacy' }, { code: 'vintage', name: 'Vintage' }, { code: 'commander', name: 'Commander' },
  { code: 'oathbreaker', name: 'Oathbreaker' }, { code: 'brawl', name: 'Brawl' }, { code: 'pauper', name: 'Pauper' },
  { code: 'penny', name: 'Penny Dreadful' }, { code: 'duel', name: 'Duel Commander' },
] as const;

// Everything the Filters panel can hold. Text boxes are kept as typed text.
export type Filters = {
  colors: string[];          // some of W U B R G C
  colorMode: ColorMode;
  colorMatch: ColorMatch;
  types: string[];           // some of FILTER_TYPES: a card with ANY of them
  subtype: string;           // words like "Elf" or "Legendary"
  mvMin: string;             // mana value (the total of the casting cost) from...
  mvMax: string;             // ...to
  rarities: string[];        // some of FILTER_RARITIES
  rules: string;             // words on the card, as a phrase
  power: string;             // like "3", ">=4"
  toughness: string;
  set: string | null;        // a set code, like "mh3"
  format: string | null;     // a format code from FILTER_FORMATS: only cards legal in it
  looks: string[];           // ids from FILTER_LOOKS: all of them
  priceMin: string;          // US dollars
  priceMax: string;
  artist: string;
};

// Nothing switched on
export const NO_FILTERS: Filters = {
  colors: [], colorMode: 'identity', colorMatch: 'within', types: [], subtype: '', mvMin: '', mvMax: '',
  rarities: [], rules: '', power: '', toughness: '', set: null, format: null, looks: [], priceMin: '', priceMax: '', artist: '',
};

/* ---------------------------------------------------------------------
   SMALL HELPERS
   --------------------------------------------------------------------- */

// Keep only letters, numbers, spaces and a few harmless marks, so what was typed
// can't change the meaning of the search (quotes and brackets are left out)
function safeWords(text: string): string {
  return text.replace(/[^\p{L}\p{N} '\-,.]/gu, ' ').replace(/\s+/g, ' ').trim();
}

// A whole number typed in a box ("" when it isn't one)
function wholeNumber(text: string): string {
  return /^\d{1,3}$/.test(text.trim()) ? String(parseInt(text.trim(), 10)) : '';
}

// A price typed in a box, like "5" or "0.50" ("" when it isn't one)
function money(text: string): string {
  return /^\d{1,5}(\.\d{1,2})?$/.test(text.trim()) ? text.trim() : '';
}

// A price typed in a box ("5.5") written the way prices are shown everywhere else: a dollar sign
// and always two digits after the point ("$5.50"). Used for the little price tag under the filters.
export function typedPrice(text: string): string {
  return `$${Number(text).toFixed(2)}`;
}

// A power or toughness typed in a box: "3" means exactly 3; "<=2" or ">=4" also work
function comparison(text: string): { op: string; value: string } | null {
  const found = /^(<=|>=|<|>|=)?\s*(\d{1,2})$/.exec(text.trim());
  return found ? { op: found[1] ?? '=', value: found[2] } : null;
}

// Several options joined with "or" inside brackets (one option needs no brackets)
function anyOf(options: string[]): string {
  return options.length === 1 ? options[0] : `(${options.join(' or ')})`;
}

// The colors part of the search, like "id<=gu" (null when no color is picked).
// Colorless on its own means "no colors". Mixed with real colors it adds nothing:
// "only these colors" already includes colorless cards, and "has all of these" can't
// also be colorless.
function colorQuery(filters: Filters): string | null {
  const real = FILTER_COLORS.filter((c) => c !== 'C' && filters.colors.includes(c));
  const word = filters.colorMode === 'identity' ? 'id' : 'c';
  if (real.length === 0) return filters.colors.includes('C') ? `${word}:c` : null;
  const op = filters.colorMatch === 'includes' ? '>=' : filters.colorMatch === 'exactly' ? '=' : '<=';
  return `${word}${op}${real.join('').toLowerCase()}`;
}

// The mana value part: "mv>=1 mv<=4", or "mv=3" when both ends are the same
function manaValueQuery(filters: Filters): string[] {
  const low = wholeNumber(filters.mvMin);
  const high = wholeNumber(filters.mvMax);
  if (low && high && low === high) return [`mv=${low}`];
  return [low && `mv>=${low}`, high && `mv<=${high}`].filter(Boolean);
}

/* ---------------------------------------------------------------------
   THE SEARCH
   --------------------------------------------------------------------- */

// All the switched-on filters as one Scryfall search ("" when nothing is on)
export function filtersQuery(filters: Filters): string {
  const parts: string[] = [];
  const colors = colorQuery(filters);
  if (colors) parts.push(colors);
  if (filters.types.length > 0) parts.push(anyOf(filters.types.map((type) => `t:${type.toLowerCase()}`)));
  for (const word of safeWords(filters.subtype).split(' ').filter(Boolean)) parts.push(`t:${word.replace(/[ ,.]/g, '')}`);
  parts.push(...manaValueQuery(filters));
  if (filters.rarities.length > 0) parts.push(anyOf(filters.rarities.map((rarity) => `r:${rarity}`)));
  const rules = safeWords(filters.rules);
  if (rules) parts.push(`o:"${rules}"`);
  const power = comparison(filters.power);
  if (power) parts.push(`pow${power.op}${power.value}`);
  const toughness = comparison(filters.toughness);
  if (toughness) parts.push(`tou${toughness.op}${toughness.value}`);
  if (filters.set && /^[a-z0-9]{2,6}$/i.test(filters.set)) parts.push(`e:${filters.set.toLowerCase()}`);
  if (filters.format && FILTER_FORMATS.some((f) => f.code === filters.format)) parts.push(`f:${filters.format}`);
  for (const look of FILTER_LOOKS) if (filters.looks.includes(look.id)) parts.push(look.query);
  const low = money(filters.priceMin);
  const high = money(filters.priceMax);
  if (low) parts.push(`usd>=${low}`);
  if (high) parts.push(`usd<=${high}`);
  const artist = safeWords(filters.artist);
  if (artist) parts.push(`a:"${artist}"`);
  return parts.join(' ');
}

// How many cards a search found, in words, with a comma in big numbers ("4,848 cards")
export function cardCount(total: number): string {
  return `${total.toLocaleString('en-US')} ${total === 1 ? 'card' : 'cards'}`;
}

// Does what was typed in the main search box look like Scryfall's own search language
// ("t:elf", "o:flying", "mv<=3", "id<=gu")? Then it is sent to Scryfall as it is.
export function looksLikeSearchSyntax(text: string): boolean {
  return /(^|\s)-?[a-z]{1,12}(:|<=|>=|=|<|>)\S/i.test(text.trim());
}

/* ---------------------------------------------------------------------
   THE CHIPS ABOVE THE CARDS
   --------------------------------------------------------------------- */

// One switched-on filter as a chip: its words (symbol codes like {G} are drawn as
// symbols by the screen), and the filters with just this one switched off again
export type FilterChip = { key: string; label: string; without: Filters };

// The chips for every switched-on filter, in the order the panel shows them
export function filterChips(filters: Filters): FilterChip[] {
  const chips: FilterChip[] = [];
  const add = (key: string, label: string, changes: Partial<Filters>) => chips.push({ key, label, without: { ...filters, ...changes } });

  const real = FILTER_COLORS.filter((c) => filters.colors.includes(c));
  if (real.length > 0) {
    const symbols = real.map((c) => `{${c}}`).join('');
    const kind = filters.colorMode === 'identity' ? 'Identity' : 'Colors';
    const only = real.length === 1 && real[0] === 'C';
    const how = only ? '' : filters.colorMatch === 'includes' ? 'has ' : filters.colorMatch === 'exactly' ? 'is ' : 'only ';
    add('colors', `${kind}: ${how}${symbols}`, { colors: [] });
  }
  if (filters.types.length > 0) add('types', filters.types.join(' or '), { types: [] });
  if (safeWords(filters.subtype)) add('subtype', safeWords(filters.subtype), { subtype: '' });
  const low = wholeNumber(filters.mvMin);
  const high = wholeNumber(filters.mvMax);
  if (low || high) add('mv', low && high ? (low === high ? `Mana value ${low}` : `Mana value ${low}–${high}`) : low ? `Mana value ${low}+` : `Mana value up to ${high}`, { mvMin: '', mvMax: '' });
  if (filters.rarities.length > 0) add('rarity', filters.rarities.map((r) => r[0].toUpperCase() + r.slice(1)).join(' or '), { rarities: [] });
  if (safeWords(filters.rules)) add('rules', `Text: ${safeWords(filters.rules)}`, { rules: '' });
  const power = comparison(filters.power);
  if (power) add('power', `Power ${power.op === '=' ? '' : power.op}${power.value}`,{ power: '' });
  const toughness = comparison(filters.toughness);
  if (toughness) add('toughness', `Toughness ${toughness.op === '=' ? '' : toughness.op}${toughness.value}`, { toughness: '' });
  if (filters.set && /^[a-z0-9]{2,6}$/i.test(filters.set)) add('set', `Set: ${filters.set.toUpperCase()}`, { set: null });
  const format = FILTER_FORMATS.find((f) => f.code === filters.format);
  if (format) add('format', `${format.name} legal`, { format: null });
  for (const look of FILTER_LOOKS) if (filters.looks.includes(look.id)) add(`look-${look.id}`, look.label, { looks: filters.looks.filter((l) => l !== look.id) });
  const priceLow = money(filters.priceMin);
  const priceHigh = money(filters.priceMax);
  if (priceLow || priceHigh) add('price', priceLow && priceHigh ? `${typedPrice(priceLow)}–${typedPrice(priceHigh)}` : priceLow ? `${typedPrice(priceLow)} and up` : `Up to ${typedPrice(priceHigh)}`, { priceMin: '', priceMax: '' });
  if (safeWords(filters.artist)) add('artist', `Artist: ${safeWords(filters.artist)}`, { artist: '' });
  return chips;
}
