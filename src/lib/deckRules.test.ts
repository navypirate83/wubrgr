/* =====================================================================
   CHECKS FOR THE DECK'S RULES (deckRules.ts)
   Run with:  node --test src/lib/deckRules.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { cardBreaks, deckCheck, deckIdentity } from './deckRules.ts';
import { deckFormat } from './deckFormats.ts';

type C = { name: string; count?: number; zone?: 'side' | 'command' | 'maybe'; extra?: Record<string, string> };
const card = (name: string, identity?: string, more: Partial<C> = {}): C => ({ name, ...(identity ? { extra: { 'Color identity': identity } } : {}), ...more });
const commander = deckFormat('commander');
const noBans = () => false;

test('the deck identity is the commanders\' colors together; none until a commander is chosen', () => {
  assert.equal(deckIdentity({ cards: [card('Sol Ring', 'C')] as never[] }, commander), null);
  assert.deepEqual(deckIdentity({ cards: [card('Atraxa', 'WUBG', { zone: 'command' })] as never[] }, commander), ['W', 'U', 'B', 'G']);
  // two commanders: their colors are put together; a colorless one is "C"
  assert.deepEqual(deckIdentity({ cards: [card('A', 'U', { zone: 'command' }), card('B', 'R', { zone: 'command' })] as never[] }, commander), ['U', 'R']);
  assert.deepEqual(deckIdentity({ cards: [card('Kozilek', 'C', { zone: 'command' })] as never[] }, commander), []);
  // a main format has no command zone at all
  assert.equal(deckIdentity({ cards: [card('Atraxa', 'WUBG', { zone: 'command' })] as never[] }, deckFormat('modern')), null);
});

test('a card outside the commander\'s colors is marked, one inside is not', () => {
  const deck = { cards: [card('Atraxa', 'WUBG', { zone: 'command' }), card('Bolt', 'R'), card('Counterspell', 'U'), card('Sol Ring', 'C'), card('Unknown')] as never[] };
  const found = cardBreaks(deck, commander, noBans);
  assert.deepEqual([...found.entries()], [[1, ['identity']]]);
});

test('banned cards, and more copies than the format allows (basic lands never)', () => {
  const deck = { cards: [card('Sol Ring', 'C'), card('Sol Ring', 'C'), card('Forest', 'G', { count: 30 }), card('Mana Crypt', 'C'), card('Idea', 'C', { zone: 'maybe' }), card('Idea', 'C', { zone: 'maybe' })] as never[] };
  const found = cardBreaks(deck, commander, (name) => name === 'Mana Crypt');
  assert.deepEqual([...found.entries()], [[0, ['copies']], [1, ['copies']], [3, ['banned']]]);
});

test('the sideboard counts with the main deck for copies; the maybe board counts for nothing', () => {
  const modern = deckFormat('modern');
  const deck = { cards: [card('Bolt', 'R', { count: 3 }), card('Bolt', 'R', { zone: 'side', count: 2 }), card('Bolt', 'R', { zone: 'maybe', count: 5 })] as never[] };
  const found = cardBreaks(deck, modern, noBans);
  assert.deepEqual([...found.keys()], [0, 1]);
});

test('Tiny Leaders marks cards with a mana value over 3', () => {
  const tlr = deckFormat('tlr');
  const deck = { cards: [{ name: 'Big', extra: { 'Mana value': '5' } }, { name: 'Small', extra: { 'Mana value': '3' } }] as never[] };
  assert.deepEqual([...cardBreaks(deck, tlr, noBans).entries()], [[0, ['value']]]);
});

test('the deck check lists the size problem and each rule with its cards', () => {
  const cards = [card('Atraxa', 'WUBG', { zone: 'command' }), card('Bolt', 'R'), card('Mana Crypt', 'C')] as never[];
  const check = deckCheck({ cards }, commander, (name) => name === 'Mana Crypt');
  assert.deepEqual(check.size, []);
  assert.deepEqual(check.rules.map((r) => [r.reason, r.cards]), [['banned', ['Mana Crypt']], ['identity', ['Bolt']]]);
  assert.equal(check.rules[1].text, "Outside the commander's colors (W U B G)");
});
