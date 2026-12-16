/* =====================================================================
   CHECKS FOR SORTING A BINDER'S CARDS BY PRICE CHANGE
   Run with:  node --test src/lib/binderSort.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { BINDER_SORTS, PRISM_SORTS, canReverse, headerFor, sortEntries } from './binderSort.ts';

// A card that was added at the given price (none: no price written), keyed by its name
const card = (name: string, added?: string, currency?: string) => ({
  key: name,
  card: { name, set: 'tst', number: '1', face: 0, image: '', ...(added ? { extra: { 'Purchase price': added, ...(currency ? { 'Purchase price currency': currency } : {}) } } : {}) },
}) as never;
// Today's price of one copy of each
const prices = new Map<string, number | null>([['up', 1.5], ['down', 1.5], ['flat', 1], ['none', 1], ['euro', 1], ['noprice', null]]);
const entries = [card('down', '2.00'), card('none'), card('up', '1.00'), card('euro', '1.00', 'EUR'), card('noprice', '1.00'), card('flat', '1.00')];
const names = (list: { key: string }[]) => list.map((e) => e.key);

test('"Gainers" puts the biggest gain first and "Losers" the biggest loss first; cards with no percent are last either way', () => {
  assert.deepEqual(names(sortEntries(entries, 'change', false, { prices, currency: 'USD' })), ['up', 'flat', 'down', 'euro', 'none', 'noprice']);
  assert.deepEqual(names(sortEntries(entries, 'change', true, { prices, currency: 'USD' })), ['down', 'flat', 'up', 'euro', 'none', 'noprice']);
});

test('the price change sort is in the menu, can be reversed, and PRISM does not have it', () => {
  assert.ok(BINDER_SORTS.some((s) => s.value === 'change' && s.short === 'Gainers' && s.reversedShort === 'Losers'));
  assert.ok(canReverse('change'));
  assert.ok(!PRISM_SORTS.some((s) => (s.value as string) === 'change'));
});

// The card number sort (only offered on a set's page): counts up like a person would (2 before 10, 12 before 12a)
test('"Card number" sorts by collector number, can be reversed, and is not in the binder or PRISM menus', () => {
  const numbered = ['10', '2', '12a', '12', '1'].map((number) => ({ key: number, card: { name: 'x', set: 'tst', number, face: 0, image: '' } }) as never);
  assert.deepEqual(names(sortEntries(numbered, 'number')), ['1', '2', '10', '12', '12a']);
  assert.deepEqual(names(sortEntries(numbered, 'number', true)), ['12a', '12', '10', '2', '1']);
  assert.equal(canReverse('number'), true);
  assert.ok(!BINDER_SORTS.some((s) => s.value === 'number'));
  assert.ok(!PRISM_SORTS.some((s) => s.value === 'number'));
});

// The owned sort (only offered on a set's page): the cards in your binders first, each group in card-number order
test('"Owned first" puts the cards you own first (flipped: the missing ones), each group by card number, with Owned / Not owned headers', () => {
  const cards = ['5', '2', '10', '1', '7'].map((number) => ({ key: number, card: { name: 'x', set: 'trk', number, face: 0, image: '' } }) as never);
  const owned = new Map([['trk/10', 2], ['trk/2', 1]]);
  assert.deepEqual(names(sortEntries(cards, 'owned', false, { owned })), ['2', '10', '1', '5', '7']);
  assert.deepEqual(names(sortEntries(cards, 'owned', true, { owned })), ['1', '5', '7', '2', '10']);
  assert.equal(canReverse('owned'), true);
  assert.ok(!BINDER_SORTS.some((s) => s.value === 'owned'));
  assert.ok(!PRISM_SORTS.some((s) => s.value === 'owned'));
  const group = (key: string) => headerFor(cards.find((c: { key: string }) => c.key === key) as never, 'owned', { owned });
  assert.deepEqual([group('10'), group('1')].map((h) => (h as { text: string }).text), ['Owned', 'Not owned']);
});

// "Then by": the second sort that puts cards in order when the main sort can't tell them apart
test('"Then by" orders the cards inside each tie, can be reversed, and an unset or matching one changes nothing', () => {
  // Four cards: two rare, two common, each with a price
  const made = (key: string, rarity: string) => ({ key, card: { name: key, set: 'tst', number: '1', face: 0, image: '', extra: { Rarity: rarity } } }) as never;
  const cards = [made('a', 'common'), made('b', 'rare'), made('c', 'common'), made('d', 'rare')];
  const price = new Map<string, number | null>([['a', 1], ['b', 2], ['c', 5], ['d', 9]]);
  // Rarest first, then the priciest first inside each rarity
  assert.deepEqual(names(sortEntries(cards, 'rarity', false, { prices: price }, { sort: 'price', reversed: false })), ['d', 'b', 'c', 'a']);
  // The "then by" turned round: cheapest first inside each rarity
  assert.deepEqual(names(sortEntries(cards, 'rarity', false, { prices: price }, { sort: 'price', reversed: true })), ['b', 'd', 'a', 'c']);
  // Nothing chosen, or the same sort as the main one: the usual name order inside each rarity
  assert.deepEqual(names(sortEntries(cards, 'rarity', false, { prices: price }, { sort: 'none', reversed: false })), ['b', 'd', 'a', 'c']);
  assert.deepEqual(names(sortEntries(cards, 'rarity', false, { prices: price }, { sort: 'rarity', reversed: false })), ['b', 'd', 'a', 'c']);
  // Name first: copies of one card in price order
  const bolts = [['x1', 3], ['x2', 1], ['x3', 2]].map(([key]) => ({ key, card: { name: 'Bolt', set: 'tst', number: String(key).slice(1), face: 0, image: '' } }) as never);
  const boltPrices = new Map<string, number | null>([['x1', 3], ['x2', 1], ['x3', 2]]);
  assert.deepEqual(names(sortEntries(bolts, 'name', false, { prices: boltPrices }, { sort: 'price', reversed: false })), ['x1', 'x3', 'x2']);
});

// The same colors are one group however they were saved, and are always drawn in W U B R G order
test('Color: cards with the same colors saved in a different order are one group, drawn as W U B R G', () => {
  const made = (key: string, colors: string) => ({ key, card: { name: key, set: 'tst', number: '1', face: 0, image: '', extra: { Colors: colors, Type: 'Creature' } } }) as never;
  const a = made('a', 'WUB');
  const b = made('b', 'BWU');
  const c = made('c', 'UWB');
  const other = made('d', 'WU');
  const ha = headerFor(a, 'color') as { id: string; cost: string };
  const hb = headerFor(b, 'color') as { id: string; cost: string };
  const hc = headerFor(c, 'color') as { id: string; cost: string };
  assert.equal(ha.id, hb.id);
  assert.equal(ha.id, hc.id);
  assert.equal(hb.cost, '{W}{U}{B}');
  assert.notEqual(ha.id, (headerFor(other, 'color') as { id: string }).id);
  // And they sort together (the two-color card first, then the three-color ones, which stay together)
  assert.deepEqual(names(sortEntries([b, other, a, c], 'color')), ['d', 'a', 'b', 'c']);
});

// Hybrid mana: a card with a two-color hybrid symbol gets its own group after the ordinary multicolor ones
test('Color: hybrid cards get their own groups (one per pair), unless they only count as one color or all five', () => {
  const made = (key: string, colors: string, cost: string, type = 'Creature') => ({ key, card: { name: key, set: 'tst', number: '1', face: 0, image: '', extra: { Colors: colors, 'Mana cost': cost, Type: type } } }) as never;
  const header = (card: never) => headerFor(card, 'color') as { id: string; kind: string; cost?: string };
  const reckoner = made('reckoner', 'WR', '{R/W}{R/W}{R/W}');
  const reckonerFlipped = made('reckoner2', 'RW', '{W/R}{W/R}');      // the same pair written the other way round
  const helix = made('helix', 'WR', '{R}{W}', 'Instant');             // an ordinary red-white card
  const queen = made('queen', 'B', '{2/B}{2/B}{2/B}', 'Sorcery');    // black only: stays in black
  const phyrexian = made('phyrexian', 'B', '{B/P}');                   // black only
  const king = made('king', 'WUBRG', '{2/W}{2/U}{2/B}{2/R}{2/G}');    // all five: stays with the five-color cards
  const sanctum = made('sanctum', 'WUBRG', '{W}{U}{B}{R}{G}', 'Legendary Enchantment');
  const finks = made('finks', 'WG', '{1}{G/W}{G/W}');
  const mixed = made('mixed', 'WBR', '{W/B}{R}');                      // a hybrid symbol and a plain color
  // The same pair is one group, drawn with Scryfall's own form of it; ordinary cards are not hybrid
  assert.equal(header(reckoner).id, header(reckonerFlipped).id);
  assert.equal(header(reckoner).cost, '{R/W}');
  assert.equal(header(finks).cost, '{G/W}');
  assert.notEqual(header(reckoner).id, header(helix).id);
  assert.equal(header(queen).id, 'B');
  assert.equal(header(phyrexian).id, 'B');
  assert.equal(header(king).id, header(sanctum).id);
  assert.equal(header(mixed).cost, '{W/B}{R}');
  // The order: black, the ordinary red-white, five colors, then the hybrid groups: two colors (R/W before G/W), then the three-color one
  const sorted = names(sortEntries([finks, king, reckonerFlipped, helix, queen, reckoner, sanctum, mixed], 'color'));
  assert.deepEqual(sorted, ['queen', 'helix', 'king', 'sanctum', 'reckoner', 'reckoner2', 'finks', 'mixed']);
});
