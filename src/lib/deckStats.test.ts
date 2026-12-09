/* =====================================================================
   TESTS: A DECK'S STATS
   Run with:  node --test src/lib/deckStats.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { deckStatsOf, mainTypeOf, standsOut, symbolsIn, type StatsEntry } from './deckStats.ts';

// A made-up card with just what the stats look at (saved details only, like a card Scryfall hasn't answered about yet)
const card = (name: string, type: string, cost: string, value: number, colors: string, rarity: string, count = 1, each: number | null = null): StatsEntry => ({
  card: { name, set: 'abc', number: '1', face: 0, image: '', count, extra: { Type: type, 'Mana cost': cost, 'Mana value': String(value), Colors: colors, Rarity: rarity } },
  each,
});

test('a card counts once, as its main type', () => {
  assert.equal(mainTypeOf('Legendary Artifact Creature — Golem'), 'Creature');
  assert.equal(mainTypeOf('Artifact Land'), 'Land');
  assert.equal(mainTypeOf('Basic Land — Island'), 'Land');
  assert.equal(mainTypeOf('Enchantment — Aura'), 'Enchantment');
  assert.equal(mainTypeOf('Instant // Sorcery'), 'Instant');
  assert.equal(mainTypeOf('Dungeon'), 'Other');
});

test('colored symbols are counted, numbers and X are not', () => {
  assert.deepEqual(symbolsIn('{2}{U}{U}'), { W: 0, U: 2, B: 0, R: 0, G: 0 });
  assert.deepEqual(symbolsIn('{X}{R}{R}'), { W: 0, U: 0, B: 0, R: 2, G: 0 });
  assert.deepEqual(symbolsIn('{W/U}{2/R}{B/P}'), { W: 1, U: 1, B: 1, R: 1, G: 0 });
  assert.deepEqual(symbolsIn(''), { W: 0, U: 0, B: 0, R: 0, G: 0 });
});

test('the deck adds up: curve, lands, types, colors, rarity and price', () => {
  const stats = deckStatsOf([
    card('Island', 'Basic Land — Island', 'none', 0, 'C', 'common', 10),
    card('Bolt', 'Instant', '{R}', 1, 'R', 'common', 1, 1.5),
    card('Elf', 'Creature — Elf', '{1}{G}', 2, 'G', 'uncommon', 2, 0.25),
    card('Golem', 'Artifact Creature — Golem', '{4}', 4, 'C', 'rare', 1, 12),
    card('Izzet Charm', 'Instant', '{U}{R}', 2, 'UR', 'uncommon', 1),
  ]);
  assert.equal(stats.total, 15);
  assert.equal(stats.lands, 10);
  assert.equal(stats.spells, 5);
  // 1 + 2*2 + 4 + 2 = 11, over 5 spells
  assert.equal(stats.averageValue, 11 / 5);
  assert.deepEqual(stats.curve, [0, 1, 3, 0, 1, 0, 0, 0]);
  assert.deepEqual(stats.types, [{ name: 'Land', count: 10 }, { name: 'Instant', count: 2 }, { name: 'Creature', count: 3 }].sort((a, b) => b.count - a.count));
  assert.equal(stats.colorCards.R, 2);
  assert.equal(stats.colorCards.U, 1);
  assert.equal(stats.colorCards.G, 2);
  assert.equal(stats.colorless, 1);
  assert.equal(stats.symbols.R, 2);
  assert.equal(stats.symbols.U, 1);
  assert.equal(stats.symbols.G, 2);
  assert.deepEqual(stats.rarity, { mythic: 0, rare: 1, uncommon: 3, common: 11, other: 0 });
  // 1.50 + 2 * 0.25 + 12 = 14
  assert.equal(stats.price, 14);
  assert.deepEqual(stats.priciest, { name: 'Golem', price: 12 });
});

test('a mana value of 7 or more goes in the last column', () => {
  const stats = deckStatsOf([card('Titan', 'Creature', '{9}', 9, 'C', 'mythic'), card('Ugin', 'Planeswalker', '{8}', 8, 'C', 'mythic')]);
  assert.equal(stats.curve[7], 2);
});

test('an empty deck has nothing to say', () => {
  const stats = deckStatsOf([]);
  assert.equal(stats.averageValue, null);
  assert.equal(stats.price, null);
  assert.equal(stats.priciest, null);
  assert.deepEqual(standsOut(stats), []);
});

test('the sentences are sums of the deck', () => {
  const stats = deckStatsOf([
    card('Island', 'Basic Land — Island', 'none', 0, 'C', 'common', 1),
    card('Cheap', 'Instant', '{R}', 1, 'R', 'common', 3),
    card('Dear', 'Creature', '{4}{U}{U}', 6, 'U', 'rare', 1),
  ]);
  assert.deepEqual(standsOut(stats), [
    '75% of your spells (3 of 4) cost 3 or less.',
    'Your costs ask for 3 red and 2 blue colored mana symbols, so about 60% red and 40% blue.',
    '1 of your 5 cards is a land.',
  ]);
});
