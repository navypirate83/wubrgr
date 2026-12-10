/* =====================================================================
   TESTS: NAMING A COPY (lib/shelfCopy.ts)
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { freeCopyName } from './shelfCopy.ts';

test('a name nobody has is kept as it is', () => {
  assert.equal(freeCopyName('Xan', ['Lara Croft'], 100), 'Xan');
});

test('a taken name gets (1), then (2), and so on, whatever the capitals', () => {
  assert.equal(freeCopyName('Xan', ['xan'], 100), 'Xan (1)');
  assert.equal(freeCopyName('Xan', ['Xan', 'Xan (1)'], 100), 'Xan (2)');
});

test('a name that already ends in a number counts up from its plain name', () => {
  assert.equal(freeCopyName('Xan (3)', ['Xan (3)'], 100), 'Xan (1)');
  assert.equal(freeCopyName('Xan (1)', ['Xan', 'Xan (1)'], 100), 'Xan (2)');
});

test('a long name is cut short to make room for the number', () => {
  const long = 'A'.repeat(40);
  const copy = freeCopyName(long, [long], 40);
  assert.equal(copy.length, 40);
  assert.ok(copy.endsWith(' (1)'));
});
