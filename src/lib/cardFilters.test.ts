/* =====================================================================
   CHECKS FOR THE CARD FINDER'S FILTERS
   Run with:  node --test src/lib/cardFilters.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { filterChips, filtersQuery, looksLikeSearchSyntax, NO_FILTERS, type Filters } from './cardFilters.ts';

// The empty filters with some things switched on
const on = (changes: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...changes });

test('no filters make no search', () => {
  assert.equal(filtersQuery(NO_FILTERS), '');
  assert.deepEqual(filterChips(NO_FILTERS), []);
});

test('colors: identity, includes, exactly and within', () => {
  assert.equal(filtersQuery(on({ colors: ['G', 'U'], colorMode: 'identity', colorMatch: 'within' })), 'id<=ug');
  assert.equal(filtersQuery(on({ colors: ['W', 'B'], colorMode: 'colors', colorMatch: 'includes' })), 'c>=wb');
  assert.equal(filtersQuery(on({ colors: ['R'], colorMode: 'colors', colorMatch: 'exactly' })), 'c=r');
});

test('colorless alone means no colors; with real colors it adds nothing', () => {
  assert.equal(filtersQuery(on({ colors: ['C'], colorMode: 'colors' })), 'c:c');
  assert.equal(filtersQuery(on({ colors: ['C'], colorMode: 'identity' })), 'id:c');
  assert.equal(filtersQuery(on({ colors: ['C', 'G'], colorMode: 'identity', colorMatch: 'within' })), 'id<=g');
});

test('several types or rarities mean any of them', () => {
  assert.equal(filtersQuery(on({ types: ['Creature'] })), 't:creature');
  assert.equal(filtersQuery(on({ types: ['Creature', 'Instant'] })), '(t:creature or t:instant)');
  assert.equal(filtersQuery(on({ rarities: ['rare', 'mythic'] })), '(r:rare or r:mythic)');
});

test('subtype words each become a type search', () => {
  assert.equal(filtersQuery(on({ subtype: 'Legendary Elf' })), 't:Legendary t:Elf');
});

test('mana value: a range, one end, or one exact number', () => {
  assert.equal(filtersQuery(on({ mvMin: '1', mvMax: '4' })), 'mv>=1 mv<=4');
  assert.equal(filtersQuery(on({ mvMax: '3' })), 'mv<=3');
  assert.equal(filtersQuery(on({ mvMin: '2', mvMax: '2' })), 'mv=2');
  assert.equal(filtersQuery(on({ mvMin: 'abc' })), '');
});

test('rules text is a quoted phrase, with anything risky taken out', () => {
  assert.equal(filtersQuery(on({ rules: 'draw a card' })), 'o:"draw a card"');
  assert.equal(filtersQuery(on({ rules: 'x" or t:land (' })), 'o:"x or t land"');
});

test('power and toughness take a number, with an optional comparison', () => {
  assert.equal(filtersQuery(on({ power: '3', toughness: '>=4' })), 'pow=3 tou>=4');
  assert.equal(filtersQuery(on({ power: 'lots' })), '');
});

// A price shown on a tag always has two digits after the point ($5.50, never $5.5)
test('the price tag shows two digits after the point', () => {
  const label = (changes: Partial<Filters>) => filterChips(on(changes)).find((chip) => chip.key === 'price')?.label;
  assert.equal(label({ priceMin: '5.5', priceMax: '10' }), '$5.50–$10.00');
  assert.equal(label({ priceMin: '2' }), '$2.00 and up');
  assert.equal(label({ priceMax: '0.5' }), 'Up to $0.50');
});

test('set, format, looks, price and artist', () => {
  assert.equal(filtersQuery(on({ set: 'MH3', format: 'commander' })), 'e:mh3 f:commander');
  assert.equal(filtersQuery(on({ format: 'not-a-format' })), '');
  assert.equal(filtersQuery(on({ looks: ['foil', 'borderless'] })), 'is:foil border:borderless');
  assert.equal(filtersQuery(on({ priceMin: '1', priceMax: '5.50' })), 'usd>=1 usd<=5.50');
  assert.equal(filtersQuery(on({ artist: 'Rebecca Guay' })), 'a:"Rebecca Guay"');
});

test('typed Scryfall search words are recognised', () => {
  assert.equal(looksLikeSearchSyntax('t:elf'), true);
  assert.equal(looksLikeSearchSyntax('lightning o:damage'), true);
  assert.equal(looksLikeSearchSyntax('mv<=3'), true);
  assert.equal(looksLikeSearchSyntax('lightning bolt'), false);
  assert.equal(looksLikeSearchSyntax('Urza: Lord'), false);
});

test('each chip switches only its own filter off', () => {
  const filters = on({ colors: ['G', 'U'], types: ['Creature'], mvMax: '4', format: 'commander' });
  const chips = filterChips(filters);
  assert.deepEqual(chips.map((c) => c.label), ['Identity: only {U}{G}', 'Creature', 'Mana value up to 4', 'Commander legal']);
  const withoutTypes = chips.find((c) => c.key === 'types')!.without;
  assert.deepEqual(withoutTypes.types, []);
  assert.deepEqual(withoutTypes.colors, ['G', 'U']);
});
