/* =====================================================================
   CHECKS FOR THE GATEKEEPER PAGE'S HELPERS
   Run with:  node --test src/lib/gatekeeper.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { fixText, gateCounts, visibleItems, type GateItem } from './gatekeeper.ts';

// Four pretend photos
const ITEMS: GateItem[] = [
  { n: 1, verdict: 'right', reason: '' },
  { n: 2, verdict: 'wrong', reason: '', fix: { status: 'confirmed', name: 'Opt', set: 'xln', number: '65', lang: 'ja' } },
  { n: 3, verdict: 'unsure', reason: '', fix: { status: 'gave up', name: '', set: '', number: '', lang: '' } },
  { n: 4, verdict: 'none', reason: '' },
];

test('"To check" leaves out only the right ones', () => {
  assert.deepEqual(visibleItems(ITEMS, 'check').map((i) => i.n), [2, 3, 4]);
  assert.deepEqual(visibleItems(ITEMS, 'right').map((i) => i.n), [1]);
});

test('counts and card lines', () => {
  assert.deepEqual(gateCounts(ITEMS), { right: 1, wrong: 1, unsure: 1, found: 1, looked: 2 });
  assert.equal(fixText(ITEMS[1].fix!), 'Real card: Opt, XLN 65, Japanese');
  assert.equal(fixText(ITEMS[2].fix!), "The real card couldn't be worked out.");
});
