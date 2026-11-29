/* =====================================================================
   CHECKS FOR THE BROWSER'S BACK ENTRIES
   Run with:  node --test src/lib/backEntries.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { entriesToAdd, positionOf, tagged } from './backEntries.ts';

test('one entry for each page on the trail, so the first page has one spare', () => {
  assert.equal(entriesToAdd(0, 1), 1);
  assert.equal(entriesToAdd(1, 4), 3);
  assert.equal(entriesToAdd(4, 4), 0);
});

test('entries left over after using the back arrow are dropped, and there is a limit', () => {
  assert.equal(entriesToAdd(5, 2), -3);
  assert.equal(entriesToAdd(0, 200), 50);
});

test('an entry keeps the router details and says where it is in the pile', () => {
  const state = tagged({ id: 'abc' }, '123', 2);
  assert.equal(state.id, 'abc');
  assert.equal(positionOf(state, '123'), 2);
});

test('an entry from another loading of the page, or with no details, is not ours', () => {
  assert.equal(positionOf(tagged(null, '123', 2), '999'), null);
  assert.equal(positionOf(null, '123'), null);
});
