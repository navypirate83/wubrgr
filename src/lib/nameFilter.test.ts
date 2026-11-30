/* =====================================================================
   CHECKS FOR "WHICH CARD DOES RETURN GO TO?"
   Run with:  node --test src/lib/nameFilter.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { bestMatch } from './nameFilter.ts';

// Some made-up cards, in the order they are on screen
const cards = [{ id: 1, name: 'Fireball' }, { id: 2, name: 'Lightning Bolt' }, { id: 3, name: 'Sol Ring' }, { id: 4, name: 'Sol Ring' }];
const name = (card: { name: string }) => card.name;

test('goes to the card whose name matches, the first of them on screen', () => {
  assert.equal(bestMatch(cards, name, 'sol')?.id, 3);
  assert.equal(bestMatch(cards, name, 'bolt')?.id, 2);
});

test('with no name matching (narrowed by type), goes to the first card showing', () => {
  assert.equal(bestMatch(cards, name, 'zzzzzz')?.id, 1);
});

test('an empty search, or no cards, goes nowhere', () => {
  assert.equal(bestMatch(cards, name, '  '), undefined);
  assert.equal(bestMatch([], name, 'sol'), undefined);
});
