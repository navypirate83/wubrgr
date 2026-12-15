/* =====================================================================
   CHECKS FOR THE COMBO CHECK'S REQUEST (src/lib/comboRequest.ts)
   Run with: node --test src/lib/*.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { comboRequest } from './comboRequest.ts';

// The commander goes in "commanders" (and the cards list), the main deck once per name, and the sideboard and maybe board stay out
test('builds the request from a deck', () => {
  const cards = [
    { name: 'Atraxa, Praetors\' Voice', zone: 'command' },
    { name: 'Sol Ring' },
    { name: 'Sol Ring' },
    { name: 'Island', zone: 'main' },
    { name: 'Rhystic Study', zone: 'side' },
    { name: 'Mana Drain', zone: 'maybe' },
  ];
  assert.deepEqual(comboRequest(cards), { commanders: ['Atraxa, Praetors\' Voice'], cards: ['Sol Ring', 'Island', 'Atraxa, Praetors\' Voice'] });
  assert.deepEqual(comboRequest([]), { commanders: [], cards: [] });
});
