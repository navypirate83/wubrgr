/* =====================================================================
   CHECKS FOR CARD SPOTS (the names that keep a binder's cards apart and in order)
   Run with:  node --test src/lib/cardSpots.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { fitSpots, highestPage, nextFreeSpot, renumberSpots, spotAt } from './cardSpots.ts';

// The card names in the binder's order (first number, then second number)
const inOrder = (cards: Record<string, string>) => Object.keys(cards)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((key) => cards[key]);

// A binder of this many cards, in spots counted with this many to a "page"
const binder = (count: number, perPage: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, place) => [spotAt(place, perPage), `card ${place}`]));

test('a new card takes the first gap, or the spot after the last card, with no limit', () => {
  assert.equal(nextFreeSpot({}, 16), '1-1');
  assert.equal(nextFreeSpot({ '1-1': 'a', '1-3': 'c' }, 16), '1-2');
  assert.equal(nextFreeSpot(binder(16, 16), 16), '2-1');
  assert.equal(nextFreeSpot(binder(20000, 9), 9), spotAt(20000, 9));
});

test('the highest page is what an older app needs saved with the binder', () => {
  assert.equal(highestPage({}), 0);
  assert.equal(highestPage({ '2-1': 'a', '11-3': 'b' }), 11);
});

test('renumbering keeps every card and its order, both ways', () => {
  const cards = binder(100, 16);
  for (const per of [1, 9, 25, 36]) {
    const moved = renumberSpots(cards, 16, per);
    assert.deepEqual(inOrder(moved), inOrder(cards));
    assert.deepEqual(renumberSpots(moved, per, 16), cards);
  }
});

test('a spot too big for the stated size is still kept, in order', () => {
  const moved = renumberSpots({ '1-30': 'b', '1-2': 'a', '2-1': 'c' }, 16, 9);
  assert.deepEqual(inOrder(moved), ['a', 'b', 'c']);
});

test('cards that already fit are sent exactly as they are; others are made to fit', () => {
  const fine = { '1-9': 'a', '4-1': 'b' };
  assert.equal(fitSpots(fine, 9), fine);
  const tight = fitSpots(binder(40, 16), 9);
  assert.ok(Object.keys(tight).every((key) => Number(key.split('-')[1]) <= 9));
  assert.deepEqual(inOrder(tight), inOrder(binder(40, 16)));
});
