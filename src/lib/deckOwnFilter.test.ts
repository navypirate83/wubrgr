/* =====================================================================
   CHECKS FOR THE DECK'S "SHOW" CHOICE
   Run with:  node --test src/lib/deckOwnFilter.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesOwnFilter, ownCounts, OWN_FILTERS } from './deckOwnFilter.ts';
import type { Mark } from './deckOwnership.ts';

test('each choice keeps the right marks', () => {
  const marks: Mark[] = [false, 'card', 'printing'];
  const kept = (filter: Parameters<typeof matchesOwnFilter>[1]) => marks.filter((m) => matchesOwnFilter(m, filter));
  assert.deepEqual(kept('all'), [false, 'card', 'printing']);
  assert.deepEqual(kept('card'), ['card']);
  assert.deepEqual(kept('printing'), ['printing']);
  assert.deepEqual(kept('both'), ['card', 'printing']);
});

test('the box lists the four choices, "All cards" first', () => {
  assert.deepEqual(OWN_FILTERS.map((f) => f.id), ['all', 'card', 'printing', 'both']);
});

test('the counts are copies, not lines, and "both" is the sum of the other two', () => {
  const cards = [
    { mark: false as Mark, copies: 1 },
    { mark: 'card' as Mark, copies: 2 },
    { mark: 'card' as Mark, copies: 1 },
    { mark: 'printing' as Mark, copies: 3 },
  ];
  const counts = ownCounts(cards, (c) => c.mark, (c) => c.copies);
  assert.deepEqual(counts, { all: 7, card: 3, printing: 3, both: 6 });
  assert.deepEqual(ownCounts([], () => false, () => 1), { all: 0, card: 0, printing: 0, both: 0 });
});
