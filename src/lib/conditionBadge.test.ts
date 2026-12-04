/* =====================================================================
   CHECKS FOR THE CONDITION BADGE (conditionBadge.ts)
   Run with:  node --test src/lib/conditionBadge.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionBadges } from './conditionBadge.ts';

const entry = (key: string, more: Record<string, unknown> = {}, condition?: string) => ({
  key, card: { set: 'm10', number: '146', face: 0, ...more, ...(condition ? { extra: { Condition: condition } } : {}) },
});

test('two entries of one printing that differ only in condition both get a badge', () => {
  const badges = conditionBadges([entry('a'), entry('b', {}, 'lightly_played'), entry('c', { number: '1' })]);
  assert.deepEqual([...badges.entries()], [['a', 'NM'], ['b', 'LP']]);
});

test('a card with no twin gets no badge, and neither do entries that differ in language or foil', () => {
  assert.equal(conditionBadges([entry('a'), entry('b', { lang: 'ja' }, 'damaged'), entry('c', { foil: true })]).size, 0);
});

test('etched and plain foil are not twins', () => {
  const badges = conditionBadges([entry('a', { foil: true }), { key: 'b', card: { set: 'm10', number: '146', foil: true, extra: { Foil: 'etched', Condition: 'damaged' } } }]);
  assert.equal(badges.size, 0);
});
