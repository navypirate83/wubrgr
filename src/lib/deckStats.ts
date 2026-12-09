/* =====================================================================
   A DECK'S STATS
   Adds up a deck for the Deck stats screen: how many cards cost each
   amount (the mana curve), how many of each card type, the colors, the
   colored mana symbols the casting costs ask for, the rarities, the price
   of the whole deck and its priciest card, plus a few plain sentences about
   what stands out.
   Only the main deck and the command zone are counted. The sideboard and
   the maybe board aren't part of the deck, so they are left out (the same
   as the deck's own total price does).
   Every sentence is a sum of the deck's own numbers, never an opinion.
   Plain TypeScript with no React in it, so it can be tested on its own.
   ===================================================================== */

import type { ScryfallCard } from './scryfall';
import type { BinderCard } from './binderStorage';
import { detailsOf } from './cardDetails.ts';

// One card of the deck as the stats see it: the card as saved, its details from Scryfall (when they
// have arrived), and the price of ONE copy (null: no price)
export type StatsEntry = { card: BinderCard & { zone?: string }; print?: ScryfallCard; each: number | null };

// The five colors, in Magic's usual order, and what each is called
export const STAT_COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
export type StatColor = (typeof STAT_COLORS)[number];
export const COLOR_NAMES: Record<StatColor, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

// The curve has a column for each mana value from 0 to 6, and one more for "7 or more"
export const CURVE_COLUMNS = 8;

export type DeckStats = {
  // Every card counted (the command zone's too), and how many of them are lands
  total: number;
  lands: number;
  // The cards that aren't lands
  spells: number;
  // The average mana value of the spells (null when there are none)
  averageValue: number | null;
  // How many spells cost 0, 1, 2 ... 6, and 7 or more
  curve: number[];
  // How many cards of each type, the most common first. A card counts once, as its main type:
  // a Land is always a Land, otherwise the first of Creature, Enchantment, Artifact, Sorcery,
  // Instant, Battle, Planeswalker that it has (the same as sorting by Type).
  types: { name: string; count: number }[];
  // How many spells are each color (a two-color card counts in both), and how many are colorless
  colorCards: Record<StatColor, number>;
  colorless: number;
  // The colored mana symbols all the costs ask for, added up. A two-color symbol like {W/U}
  // counts for both of its colors.
  symbols: Record<StatColor, number>;
  // How many cards of each rarity
  rarity: { mythic: number; rare: number; uncommon: number; common: number; other: number };
  // What the deck costs in all (null: none of its cards has a price), and its priciest card
  price: number | null;
  priciest: { name: string; price: number } | null;
};

// The types a card can have for the "Card types" bars, in the order used to pick the main one
const TYPE_ORDER = ['Creature', 'Enchantment', 'Artifact', 'Sorcery', 'Instant', 'Battle', 'Planeswalker'];

// A card's main type from its type line, like "Legendary Artifact Creature — Golem"
export function mainTypeOf(typeLine: string): string {
  // Only what's before the dash counts ("Island" in "Land — Island" isn't a type), and only the front side
  const types = typeLine.split('//')[0].split('—')[0];
  const has = (type: string) => new RegExp(`\\b${type}\\b`, 'i').test(types);
  if (has('Land')) return 'Land';
  return TYPE_ORDER.find(has) ?? 'Other';
}

// How many copies of a card the deck has
function copies(card: BinderCard): number {
  return Number.isInteger(card.count) && card.count! >= 1 ? card.count! : 1;
}

// The coloured symbols in a casting cost: "{2}{W/U}{R}" gives W 1, U 1, R 1. Numbers and X count
// for nothing; a symbol with two colors counts for each of them; "{W/P}" (pay 2 life instead) counts as W.
export function symbolsIn(cost: string): Record<StatColor, number> {
  const found: Record<StatColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const match of cost.matchAll(/\{([^}]+)\}/g)) {
    for (const piece of match[1].split('/')) {
      if ((STAT_COLORS as readonly string[]).includes(piece)) found[piece as StatColor] += 1;
    }
  }
  return found;
}

// Add a deck up
export function deckStatsOf(entries: StatsEntry[]): DeckStats {
  const stats: DeckStats = {
    total: 0, lands: 0, spells: 0, averageValue: null,
    curve: new Array(CURVE_COLUMNS).fill(0), types: [],
    colorCards: { W: 0, U: 0, B: 0, R: 0, G: 0 }, colorless: 0,
    symbols: { W: 0, U: 0, B: 0, R: 0, G: 0 },
    rarity: { mythic: 0, rare: 0, uncommon: 0, common: 0, other: 0 },
    price: null, priciest: null,
  };
  const typeCounts = new Map<string, number>();
  let valueTotal = 0;

  for (const { card, print, each } of entries) {
    const count = copies(card);
    // What's known about the card: Scryfall's details if they have arrived, else what was saved with it
    const details = print ? { ...(card.extra ?? {}), ...detailsOf(print) } : (card.extra ?? {});
    const typeLine = details.Type ?? '';
    const type = mainTypeOf(typeLine);
    const cost = details['Mana cost'] && details['Mana cost'] !== 'none' ? details['Mana cost'] : '';

    stats.total += count;
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + count);

    const rarity = (details.Rarity ?? '').toLowerCase();
    if (rarity === 'mythic' || rarity === 'rare' || rarity === 'uncommon' || rarity === 'common') stats.rarity[rarity] += count;
    else stats.rarity.other += count;

    if (each !== null) {
      stats.price = (stats.price ?? 0) + each * count;
      if (!stats.priciest || each > stats.priciest.price) stats.priciest = { name: card.name, price: each };
    }

    if (type === 'Land') { stats.lands += count; continue; }

    // A spell: its place on the curve, its colors and its colored symbols
    stats.spells += count;
    const value = Number(details['Mana value']);
    const mana = Number.isFinite(value) ? value : 0;
    valueTotal += mana * count;
    stats.curve[Math.min(CURVE_COLUMNS - 1, Math.max(0, Math.floor(mana)))] += count;

    const colors = (details.Colors ?? '').split('').filter((c) => (STAT_COLORS as readonly string[]).includes(c)) as StatColor[];
    if (colors.length === 0) stats.colorless += count;
    for (const color of colors) stats.colorCards[color] += count;
    const symbols = symbolsIn(cost);
    for (const color of STAT_COLORS) stats.symbols[color] += symbols[color] * count;
  }

  stats.averageValue = stats.spells > 0 ? valueTotal / stats.spells : null;
  stats.types = [...typeCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (stats.price !== null) stats.price = Math.round(stats.price * 100) / 100;
  return stats;
}

// A list in words: "red", "red and blue", "red, blue and green"
function wordList(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

// The plain sentences for "What stands out". Each is arithmetic on the deck's own numbers, so none of
// them is ever an opinion; a sentence with nothing to say (no spells, no colored symbols) is left out.
export function standsOut(stats: DeckStats): string[] {
  const lines: string[] = [];

  // How many spells are cheap
  if (stats.spells > 0) {
    const cheap = stats.curve.slice(0, 4).reduce((sum, n) => sum + n, 0);
    lines.push(`${Math.round((cheap / stats.spells) * 100)}% of your spells (${cheap} of ${stats.spells}) cost 3 or less.`);
  }

  // The colored symbols the costs ask for, and each color's share of them
  const asked = STAT_COLORS.filter((c) => stats.symbols[c] > 0).sort((a, b) => stats.symbols[b] - stats.symbols[a]);
  if (asked.length > 0) {
    const sum = asked.reduce((total, c) => total + stats.symbols[c], 0);
    const counts = wordList(asked.map((c) => `${stats.symbols[c]} ${COLOR_NAMES[c]}`));
    const shares = asked.length > 1 ? `, so about ${wordList(asked.map((c) => `${Math.round((stats.symbols[c] / sum) * 100)}% ${COLOR_NAMES[c]}`))}` : '';
    lines.push(`Your costs ask for ${counts} colored mana symbols${shares}.`);
  }

  // How many cards are lands
  if (stats.total > 0) lines.push(`${stats.lands} of your ${stats.total} cards ${stats.lands === 1 ? 'is a land' : 'are lands'}.`);
  return lines;
}
