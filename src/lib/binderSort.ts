/* =====================================================================
   SORTING A BINDER'S CARDS (the List and Grid views)
   The ways to sort, and the sorting itself. Each sort puts the cards in
   a set order, and cards that tie are put in name order (A to Z):
   - name:   A to Z                       (tap again: Z to A)
   - added:  newest added first           (tap again: oldest first)
   - price:  most valuable first          (tap again: cheapest first)
             (what ONE copy of the card is worth at the store chosen in
             Settings, not the whole stack; cards with no price always go last)
   - change: biggest price gain first (tap again: biggest loss first). How far
             ONE copy's price today has moved, in percent, from its price on the
             day it was added (see priceChange.ts); cards with no such percent
             always go last
   - color:  White, Blue, Black, Red, Green (one color each), then every
             two-color pairing, then three colors and more (each exact
             set of colors is its own group), then colorless, then Lands
   - set:    in the order the sets came out, oldest first (tap again:
             newest first)
   - type:   Creatures, Enchantments, Artifacts, Sorceries, Instants,
             Battles, Planeswalkers, Lands (then anything else). A card
             with two types goes by the first one in that list, so an
             Artifact Creature is a Creature. The exception: anything
             that is a Land is a Land, whatever else it is (an Artifact
             Land, or a Land Creature, goes under Lands)
   - rarity: Mythic, Rare, Uncommon, Common, Special (tap again: Common
             first)
   - value:  mana value (the casting cost's total), lowest first (tap
             again: highest first)
   Color and Type have no reverse. Tapping the sort already in use
   reverses the ones that can be reversed; picking a different sort starts
   it in its usual direction.
   The colors, type, rarity, set date and mana value come from the details
   saved WITH each card (see cardDetails.ts). A card that somehow doesn't
   have one yet falls back on the card's details looked up from Scryfall if
   they've arrived; a card with neither always goes last.
   Plain TypeScript with no React in it.
   ===================================================================== */

import type { ScryfallCard } from './scryfall';
import { priceChangeOf } from './priceChange.ts';
import type { BinderCard } from './binderStorage';
import { colorsOf, costOf, manaValueOf, storedDetails, typeLineOf, type StoredDetails } from './cardDetails.ts';

// A card in the list, and its spot (which tells it apart from the others)
export type SortEntry = { key: string; card: BinderCard };

export type BinderSort = 'name' | 'added' | 'price' | 'change' | 'color' | 'set' | 'type' | 'rarity' | 'value' | 'number' | 'owned';

// The sorts, in the order the menu lists them. Each has its name in the
// menu and the short word on the Sort button, in its usual direction and
// (for the ones that can be reversed) in the reversed one.
export type SortOption = {
  value: BinderSort;
  name: string;
  short: string;
  reversedName?: string;     // none: this sort can't be reversed
  reversedShort?: string;
};
export const BINDER_SORTS: SortOption[] = [
  { value: 'name', name: 'Name (A to Z)', short: 'A–Z', reversedName: 'Name (Z to A)', reversedShort: 'Z–A' },
  { value: 'added', name: 'Newest added', short: 'Newest', reversedName: 'Oldest added', reversedShort: 'Oldest' },
  { value: 'price', name: 'Price (highest first)', short: 'Priciest', reversedName: 'Price (lowest first)', reversedShort: 'Cheapest' },
  { value: 'change', name: 'Price change (biggest gain first)', short: 'Gainers', reversedName: 'Price change (biggest loss first)', reversedShort: 'Losers' },
  { value: 'color', name: 'Color', short: 'Color' },
  { value: 'set', name: 'Set (oldest first)', short: 'Old sets', reversedName: 'Set (newest first)', reversedShort: 'New sets' },
  { value: 'type', name: 'Type', short: 'Type' },
  { value: 'rarity', name: 'Rarity (rarest first)', short: 'Rarest', reversedName: 'Rarity (most common first)', reversedShort: 'Common' },
  { value: 'value', name: 'Mana value (lowest first)', short: 'Low mana', reversedName: 'Mana value (highest first)', reversedShort: 'High mana' },
];
// The collector-number sort. It's only offered on a set's page in the Card Finder (see setView.ts), so
// it isn't in the binder menu above: in a binder the cards come from many sets, where it means little.
export const NUMBER_SORT: SortOption = { value: 'number', name: 'Card number (lowest first)', short: 'Low #', reversedName: 'Card number (highest first)', reversedShort: 'High #' };
// "Owned first" (only on a set's page in the Card Finder, like the one above): the cards you have in your binders first, then the
// ones you don't; flipped, the missing ones first. Within each group the cards are in set order (by card number).
export const OWNED_SORT: SortOption = { value: 'owned', name: 'Owned first', short: 'Owned', reversedName: 'Not owned first', reversedShort: 'Missing' };
export const DEFAULT_BINDER_SORT: BinderSort = 'name';

// The "then by" sort: how cards the main sort can't tell apart are put in order ("none": by name, as always).
// Any of the sorts that sort on a detail of the card can be one, so not Name (it is already the last
// word) and not the two that only the Card Finder's set page has.
export type ThenSort = 'none' | 'added' | 'price' | 'change' | 'color' | 'set' | 'type' | 'rarity' | 'value';
export const THEN_SORTS: SortOption[] = BINDER_SORTS.filter((s) => s.value !== 'name');
export const DEFAULT_THEN_SORT: ThenSort = 'none';
// Keep only a real "then by" name (anything else becomes "none")
export function cleanThenSort(value: unknown): ThenSort {
  return THEN_SORTS.some((sort) => sort.value === value) ? (value as ThenSort) : DEFAULT_THEN_SORT;
}
// Can this "then by" sort be reversed?
export function canReverseThen(sort: ThenSort): boolean {
  return THEN_SORTS.find((s) => s.value === sort)?.reversedName !== undefined;
}
// The "then by" choice is saved as text: the sort's name, with ":r" after it when it's the other
// way round, or "none". These turn that text into the sort and back, and clean up anything odd.
export function parseThen(text: unknown): { sort: ThenSort; reversed: boolean } {
  const [name, flag] = String(text ?? '').split(':');
  const sort = cleanThenSort(name);
  return { sort, reversed: sort !== 'none' && flag === 'r' && canReverseThen(sort) };
}
export function thenText(sort: ThenSort, reversed: boolean): string {
  return sort === 'none' ? 'none' : reversed && canReverseThen(sort) ? `${sort}:r` : sort;
}
export function cleanThenText(text: unknown): string {
  const { sort, reversed } = parseThen(text);
  return thenText(sort, reversed);
}

// PRISM's Cards tab has its own sorts: the usual ones without Price (a card has
// several printings at different prices), plus two of its own at the top:
//  - "Shared first": the cards used by two or more decks first, then A to Z. That's where it starts.
//  - "Most shared, then by deck" ("decks"): the cards in the most decks first, counting down, then the
//    cards only one deck uses, deck by deck in slot order (see prismOrder.ts). It has header bars.
// ("shared" has no reverse and no header bars; "decks" has no reverse.)
export type PrismSort = 'shared' | 'decks' | Exclude<BinderSort, 'price' | 'change' | 'number' | 'owned'>;
export type PrismSortOption = { value: PrismSort; name: string; short: string; reversedName?: string; reversedShort?: string };
export const PRISM_SORTS: PrismSortOption[] = [
  { value: 'shared', name: 'Shared first', short: 'Shared' },
  { value: 'decks', name: 'Most shared, then by deck', short: 'By decks' },
  ...BINDER_SORTS.filter((s) => s.value !== 'price' && s.value !== 'change') as PrismSortOption[],
];
export const DEFAULT_PRISM_SORT: PrismSort = 'shared';
// Keep only a real PRISM sort name (anything else becomes the default)
export function cleanPrismSort(value: unknown): PrismSort {
  return PRISM_SORTS.some((sort) => sort.value === value) ? (value as PrismSort) : DEFAULT_PRISM_SORT;
}
// Can this PRISM sort be reversed?
export function canReversePrism(sort: PrismSort): boolean {
  return PRISM_SORTS.find((s) => s.value === sort)?.reversedName !== undefined;
}

// Keep only a real sort name (anything else becomes the default)
export function cleanBinderSort(value: unknown): BinderSort {
  return BINDER_SORTS.some((sort) => sort.value === value) ? (value as BinderSort) : DEFAULT_BINDER_SORT;
}

// Can this sort be reversed?
export function canReverse(sort: BinderSort): boolean {
  return [...BINDER_SORTS, NUMBER_SORT, OWNED_SORT].find((s) => s.value === sort)?.reversedName !== undefined;
}

// What the sorting can look at besides the cards themselves: each card's
// details from Scryfall (by "set/number" in lowercase), and what ONE copy
// of each card is worth (by spot), so how many copies you own
// doesn't change where a card sorts
export type SortContext = {
  // How many copies of each printing are in your binders, by "set/number" in lowercase (a set's page: see setOwned.ts)
  owned?: Map<string, number>;
  printings?: Map<string, ScryfallCard>;
  prices?: Map<string, number | null>;
  // The money those prices are in (for comparing with the price a card was added at)
  currency?: 'USD' | 'EUR';
  // Which of the saved prices that is (see PRICE_SLOTS in prices.ts)
  slot?: number;
};

/* ---------------------------------------------------------------------
   THE ORDERS (each gives a number to compare: lower comes first)
   --------------------------------------------------------------------- */

// Color: one color alone first (White, Blue, Black, Red, Green), then two
// colors, then three, and so on. Every exact set of colors is its own group
// (the number is 100 for each color in it, plus a small number that tells
// the groups of that size apart). Colorless comes after all of those, then
// Lands. The Lands go in the order of the colors too: Plains (white), Island
// (blue), Swamp (black), Mountain (red), Forest (green), then lands with none
// of those types (a land with two, like "Plains Island", goes by its first).
function colorGroup(colors: string[], typeLine: string | undefined): number {
  if (isLandType(typeLine)) return 60000 + landColorRank(typeLine ?? '');
  if (colors.length === 0) return 50000;
  const small = colors.reduce((sum, letter) => sum + 2 ** 'WUBRG'.indexOf(letter), 0);
  return colors.length * 100 + small;
}

// HYBRID MANA. A card with a hybrid symbol of two colors, like {R/W} ("red or white"), gets a group of its own
// (one for each pair, so {R/W} and {W/R} are the same group), after all the ordinary multicolor groups
// and before colorless and lands, in the same order as those (by its colors). It doesn't count when the card
// only has one color anyway ({2/B}, {B/P}: those stay in that color's group) or all five (they stay with the
// five-color cards, like Reaper King and Sanctum of All). A hybrid symbol with a plain color beside it
// ({W/B}{R}) is a group of its own too, named by all its symbols.
// The ten pairs, written the way Scryfall draws them ({G/W}, never {W/G})
const HYBRID_PAIRS = ['W/U', 'U/B', 'B/R', 'R/G', 'G/W', 'W/B', 'U/R', 'B/G', 'R/W', 'G/U'];
function canonicalPair(symbol: string): string | null {
  const m = /^([WUBRG])\/([WUBRG])$/.exec(symbol);
  if (!m || m[1] === m[2]) return null;
  return HYBRID_PAIRS.find((pair) => (pair[0] === m[1] && pair[2] === m[2]) || (pair[0] === m[2] && pair[2] === m[1])) ?? null;
}
// The hybrid group a card belongs to: its key (for telling groups apart) and its symbols as text (for the
// header bar), or null when it has none
export function hybridGroup(details: StoredDetails): { key: string; cost: string } | null {
  const colors = details.colors;
  if (!details.cost || !colors || colors.length < 2 || colors.length > 4 || isLandType(details.type)) return null;
  const symbols = [...details.cost.split(' // ')[0].matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  const pairs = [...new Set(symbols.map(canonicalPair).filter((p): p is string => p !== null))]
    .sort((a, b) => HYBRID_PAIRS.indexOf(a) - HYBRID_PAIRS.indexOf(b));
  if (pairs.length === 0) return null;
  const plain = [...new Set(symbols.filter((s) => /^[WUBRG]$/.test(s)))].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
  return { key: `${pairs.join('+')}|${plain.join('')}`, cost: pairs.map((p) => `{${p}}`).join('') + plain.map((l) => `{${l}}`).join('') };
}
// Where a card's color group sits (smaller comes first), and the group's key to tell two hybrid groups in the same place apart
function colorSortKey(details: StoredDetails): { rank: number; key: string } {
  const hybrid = hybridGroup(details);
  if (hybrid && details.colors) {
    const small = details.colors.reduce((sum, letter) => sum + 2 ** 'WUBRG'.indexOf(letter), 0);
    return { rank: 10000 + details.colors.length * 100 + small, key: hybrid.key };
  }
  return { rank: colorGroup(details.colors ?? [], details.type), key: '' };
}

// Type: Creatures 0, Enchantments 1, Artifacts 2, Sorceries 3, Instants 4,
// Battles 5, Planeswalkers 6, Lands 7, anything else 8. A card with more
// than one type counts as the first of its types in this list, EXCEPT a
// Land, which is always a Land. Only the types before the dash are
// looked at ("Creature", not the "Island" in "Land — Island").
const TYPE_ORDER = ['creature', 'enchantment', 'artifact', 'sorcery', 'instant', 'battle', 'planeswalker', 'land'];
// Is this type line a Land? (Only the types before the dash are looked at;
// a card with no type saved yet isn't counted as one.)
function isLandType(typeLine: string | undefined): boolean {
  return typeLine !== undefined && /\bland\b/.test(typeLine.toLowerCase().split('//')[0].split('—')[0]);
}
// Where a land goes among the lands: 0 Plains, 1 Island, 2 Swamp, 3 Mountain,
// 4 Forest (the basic land types after the dash in its type line), 5 for
// any other land
const BASIC_LAND_TYPES = ['plains', 'island', 'swamp', 'mountain', 'forest'];
function landColorRank(typeLine: string): number {
  const after = typeLine.toLowerCase().split('//')[0].split('—')[1] ?? '';
  const found = BASIC_LAND_TYPES.findIndex((type) => new RegExp(`\\b${type}\\b`).test(after));
  return found === -1 ? BASIC_LAND_TYPES.length : found;
}
function typeRank(typeLine: string): number {
  const types = typeLine.toLowerCase().split('//')[0].split('—')[0];
  const has = (type: string) => new RegExp(`\\b${type}\\b`).test(types);
  if (has('land')) return TYPE_ORDER.indexOf('land');
  const found = TYPE_ORDER.findIndex(has);
  return found === -1 ? TYPE_ORDER.length : found;
}

// Rarity: Mythic 0, Rare 1, Uncommon 2, Common 3, Special (and anything
// else, like "bonus") 4
const RARITY_ORDER = ['mythic', 'rare', 'uncommon', 'common'];
function rarityRank(rarity: string): number {
  const found = RARITY_ORDER.indexOf(rarity.toLowerCase());
  return found === -1 ? RARITY_ORDER.length : found;
}

/* ---------------------------------------------------------------------
   SORTING
   --------------------------------------------------------------------- */

// A to Z by name, then by set and collector number so equal names come out
// in a steady order
function byName(a: SortEntry, b: SortEntry): number {
  return a.card.name.localeCompare(b.card.name) || a.card.set.localeCompare(b.card.set)
    || a.card.number.localeCompare(b.card.number, undefined, { numeric: true });
}

// A card's details for sorting: what's saved with the card, and for
// anything not saved, what the lookup found
function detailsFor(entry: SortEntry, context: SortContext): StoredDetails {
  const saved = storedDetails(entry.card);
  const print = context.printings?.get(`${entry.card.set}/${entry.card.number}`.toLowerCase());
  return {
    rarity: saved.rarity ?? print?.rarity,
    colors: saved.colors ?? (print ? colorsOf(print) : undefined),
    type: saved.type ?? (print ? typeLineOf(print) : undefined),
    cmc: saved.cmc ?? (print ? manaValueOf(print) : undefined),
    released: saved.released ?? print?.released_at,
    cost: saved.cost ?? (print ? costOf(print) : undefined),
  };
}

// One card ready to be compared: the card and the details sorting needs
type Item = { entry: SortEntry; details: StoredDetails };
type Compare = (a: Item, b: Item) => number;

// How two cards compare under ONE sort. "tie" decides when the sort can't tell them apart (both
// have the same price, say), and also when neither has anything to go by. A card the sort has
// nothing to go by (a missing detail, or no price) always goes last, whichever way round.
function comparatorFor(sort: BinderSort, reversed: boolean, context: SortContext, tie: Compare): Compare {
  const direction = reversed && canReverse(sort) ? -1 : 1;
  // Compare by something found for each card: a number or text (undefined = nothing to go by, so last)
  const by = (value: (item: Item) => number | string | undefined, flip = 1): Compare => (a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === undefined || vb === undefined) return (va === undefined ? 1 : 0) - (vb === undefined ? 1 : 0) || tie(a, b);
    const compared = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
    return compared * direction * flip || tie(a, b);
  };
  switch (sort) {
    case 'added':
      // Newest first (so the dates compare backwards); no date counts as oldest
      return by((item) => item.entry.card.added ?? '', -1);
    case 'price':
      // Most valuable first, by the price of one copy; no price (or not loaded) last
      return by((item) => context.prices?.get(item.entry.key) ?? undefined, -1);
    case 'change':
      // Biggest gain first, by how many percent one copy's price has moved since the card was added;
      // no added price, no price today, or different money: last
      return by((item) => priceChangeOf(item.entry.card.extra, context.prices?.get(item.entry.key), context.currency ?? 'USD', context.slot)?.percent ?? undefined, -1);
    case 'number':
      // By collector number, counting up (2 before 10; 12a after 12); ties by name
      return (a, b) => a.entry.card.number.localeCompare(b.entry.card.number, undefined, { numeric: true }) * direction || tie(a, b);
    case 'owned': {
      // The cards you have, then the ones you don't (flipped: the other way round); each group in card-number order
      const have = (item: Item) => ((context.owned?.get(`${item.entry.card.set}/${item.entry.card.number}`.toLowerCase()) ?? 0) > 0 ? 0 : 1);
      return (a, b) => (have(a) - have(b)) * direction
        || a.entry.card.number.localeCompare(b.entry.card.number, undefined, { numeric: true }) || tie(a, b);
    }
    case 'color':
      // By the group's place, then (for two different hybrid groups in the same place) by the group's own key
      return (a, b) => {
        const ga = a.details.colors ? colorSortKey(a.details) : undefined;
        const gb = b.details.colors ? colorSortKey(b.details) : undefined;
        if (ga === undefined || gb === undefined) return (ga === undefined ? 1 : 0) - (gb === undefined ? 1 : 0) || tie(a, b);
        return ga.rank - gb.rank || (ga.key < gb.key ? -1 : ga.key > gb.key ? 1 : 0) || tie(a, b);
      };
    case 'set':
      // Oldest set first; sets from the same day by set code, then collector number
      return by((item) => (item.details.released ? `${item.details.released} ${item.entry.card.set} ${item.entry.card.number.padStart(6, '0')}` : undefined));
    case 'type':
      return by((item) => (item.details.type !== undefined ? typeRank(item.details.type) : undefined));
    case 'rarity':
      return by((item) => (item.details.rarity !== undefined ? rarityRank(item.details.rarity) : undefined));
    case 'value':
      return by((item) => item.details.cmc);
    default:
      // Name: A to Z. Two cards with the same name go to the "then by" sort, if there is one, before set and number
      return (a, b) => (a.entry.card.name.localeCompare(b.entry.card.name) * direction) || tie(a, b) || byName(a.entry, b.entry) * direction;
  }
}

// A new list of the cards, in the order chosen ("reversed": the other way
// round, for the sorts that can be; ignored for the others). The cards given
// aren't changed. A card the sort has nothing to go by (a missing detail, or
// no price) always goes last, whichever way round, and ties go to the "then by"
// sort (if one is chosen, and isn't the same as the main one), then to name order.
export function sortEntries(entries: SortEntry[], sort: BinderSort, reversed = false, context: SortContext = {}, then?: { sort: ThenSort; reversed: boolean }): SortEntry[] {
  const list: Item[] = entries.map((entry) => ({ entry, details: detailsFor(entry, context) }));
  const byNameOnly: Compare = (a, b) => byName(a.entry, b.entry);
  // The second sort, used only for cards the first one can't tell apart
  const second: Compare = then && then.sort !== 'none' && then.sort !== sort
    ? comparatorFor(then.sort, then.reversed, context, byNameOnly) : byNameOnly;
  list.sort(comparatorFor(sort, reversed, context, second));
  return list.map((item) => item.entry);
}

/* ---------------------------------------------------------------------
   THE HEADERS BETWEEN GROUPS
   Under some sorts the list and grid put a small header bar above each
   group of cards. Each card works out which group it is in (its header),
   and a new bar goes in wherever the next card's group is a different one.
   - name:  the first letter (A, B, C ... and # for names that don't
            start with a letter)
   - color: the group's mana symbols ({W}, {W}{U}, ...), {C} for
            colorless, and a little mountain picture for Lands
   - type:  the name of the type (Creature, Instant, ...)
   - set:   the set's symbol, its code and its name
   - value: the mana value as a number symbol ({0}, {1}, ...)
   - owned: "Owned" and "Not owned" (from what's in your binders)
   - added, price, change, number and rarity: no headers
   A card whose details haven't arrived yet goes under "Unknown".
   --------------------------------------------------------------------- */

// "id" tells groups apart (two cards with the same id are in one group);
// the other parts say how to draw the bar
export type SortHeader =
  | { id: string; kind: 'text'; text: string }
  | { id: string; kind: 'mana'; cost: string }          // Scryfall's symbols, like "{W}{U}"
  | { id: string; kind: 'land' }                        // the little mountain picture
  | { id: string; kind: 'set'; code: string; name: string };

const UNKNOWN_HEADER: SortHeader = { id: 'unknown', kind: 'text', text: 'Unknown' };
const TYPE_NAMES = ['Creature', 'Enchantment', 'Artifact', 'Sorcery', 'Instant', 'Battle', 'Planeswalker', 'Land', 'Other'];

// Does this sort have headers?
export function hasHeaders(sort: BinderSort): boolean {
  return sort === 'name' || sort === 'color' || sort === 'type' || sort === 'set' || sort === 'value' || sort === 'owned';
}

// The header a card falls under for this sort (null: this sort has none)
export function headerFor(entry: SortEntry, sort: BinderSort, context: SortContext = {}): SortHeader | null {
  if (!hasHeaders(sort)) return null;
  const details = detailsFor(entry, context);
  switch (sort) {
    case 'color': {
      if (!details.colors) return UNKNOWN_HEADER;
      if (isLandType(details.type)) return { id: 'land', kind: 'land' };
      // A hybrid card (see hybridGroup): its own bar, drawn with its hybrid symbols
      const hybrid = hybridGroup(details);
      if (hybrid) return { id: `hybrid-${hybrid.key}`, kind: 'mana', cost: hybrid.cost };
      if (details.colors.length === 0) return { id: 'C', kind: 'mana', cost: '{C}' };
      return { id: details.colors.join(''), kind: 'mana', cost: details.colors.map((letter) => `{${letter}}`).join('') };
    }
    case 'type': {
      if (details.type === undefined) return UNKNOWN_HEADER;
      const name = TYPE_NAMES[typeRank(details.type)];
      return { id: name, kind: 'text', text: name };
    }
    case 'set': {
      const code = entry.card.set.toLowerCase();
      const print = context.printings?.get(`${entry.card.set}/${entry.card.number}`.toLowerCase());
      const name = entry.card.extra?.['Set name'] ?? print?.set_name ?? '';
      return { id: code, kind: 'set', code: code.toUpperCase(), name };
    }
    case 'owned': {
      const have = (context.owned?.get(`${entry.card.set}/${entry.card.number}`.toLowerCase()) ?? 0) > 0;
      return have ? { id: 'owned', kind: 'text', text: 'Owned' } : { id: 'not-owned', kind: 'text', text: 'Not owned' };
    }
    case 'value': {
      if (details.cmc === undefined) return UNKNOWN_HEADER;
      // Half-point costs (some joke cards) go with the whole number below them
      const whole = Math.floor(details.cmc);
      return whole <= 20
        ? { id: String(whole), kind: 'mana', cost: `{${whole}}` }
        : { id: String(whole), kind: 'text', text: String(whole) };
    }
    default: {
      // Name: the first letter (without accents), or "#" for anything else
      const letter = entry.card.name.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
      const text = /[A-Z]/.test(letter) ? letter : '#';
      return { id: text, kind: 'text', text };
    }
  }
}
