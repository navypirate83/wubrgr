// Tests for the order of the decks on a PRISM set's Decks tab
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commonCounts, orderPrismDecks } from './prismDeckSort.ts';
import { parseShelfSort, pickedShelfSort } from './shelfSort.ts';

// Four made-up decks, in the order of the Decks page
const decks = [
  { id: 'z', name: 'Zombies', cards: ['Sol Ring', 'Swamp', 'Gravecrawler'] },
  { id: 'a', name: 'Angels', cards: ['sol ring', 'Plains', 'Smothering Tithe'] },
  { id: 'm', name: 'Merfolk', cards: ['Island', 'Swamp'] },
  { id: 'b', name: '{B} Burn', cards: ['Sol Ring', 'Gravecrawler', 'Gravecrawler'] },
];
// Zombies is in slot 2 and Angels in slot 1
const slots: Record<string, number> = { z: 2, a: 1 };
const slotOf = (id: string) => slots[id];
const counts = commonCounts(decks, new Set(['z', 'a']));
// The ids in order for a saved choice
const order = (saved: string) => orderPrismDecks(decks, parseShelfSort('prismdecks', saved), slotOf, counts).map((d) => d.id).join('');

test('cards in common: each name once, basic lands left out, a deck in the set is compared with the others', () => {
  assert.equal(counts.get('z'), 1);   // Sol Ring is also in Angels
  assert.equal(counts.get('a'), 1);
  assert.equal(counts.get('m'), 0);   // only basic lands
  assert.equal(counts.get('b'), 2);   // Sol Ring and Gravecrawler (counted once)
});

test('nothing in the set: nothing in common', () => {
  assert.ok([...commonCounts(decks, new Set()).values()].every((n) => n === 0));
});

test('by slot is where it starts; decks without a slot keep the Decks page order', () => {
  assert.deepEqual(parseShelfSort('prismdecks', undefined), { sort: 'slot', reversed: false });
  assert.deepEqual(parseShelfSort('prismdecks', 'mine'), { sort: 'slot', reversed: false });
  assert.equal(order('slot'), 'azmb');
});

test('by name (symbol braces ignored), and the other way round', () => {
  assert.equal(order('name'), 'abmz');
  assert.equal(order('name:r'), 'zmba');
});

test('same as the Decks page', () => {
  assert.equal(order('page'), 'zamb');
});

test('most cards in common, ties A to Z both ways round', () => {
  assert.equal(order('common'), 'bazm');
  assert.equal(order('common:r'), 'mazb');
});

test('picking the sort in use flips it only when it can be turned round', () => {
  assert.equal(pickedShelfSort('prismdecks', 'common', 'common'), 'common:r');
  assert.equal(pickedShelfSort('prismdecks', 'slot', 'slot'), 'slot');
  assert.equal(pickedShelfSort('prismdecks', 'page', 'page'), 'page');
});
