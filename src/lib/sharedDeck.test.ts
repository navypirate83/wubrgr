/* =====================================================================
   TESTS: THE BARS ON A SHARED DECK PAGE
   Run with:  node --test src/lib/sharedDeck.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { partOf, sharedDeckHeader, withType } from './sharedDeck.ts';

// A made-up card with just what the bars look at
const entry = (name: string, typeLine: string, zone?: string) =>
  ({ key: name, card: withType({ name, set: 'abc', number: '1', face: 0, image: '', typeLine, zone }) }) as never;
const text = (header: unknown) => (header as { text?: string } | null)?.text ?? null;
const base = { headersOn: true, hasCommand: true, commandTitle: 'Commander' };

test('the command zone keeps its label whatever the sort or switch', () => {
  const boss = entry('Boss', 'Legendary Creature', 'command');
  assert.equal(text(sharedDeckHeader(boss, { ...base, sort: 'type' })), 'Commander');
  assert.equal(text(sharedDeckHeader(boss, { ...base, sort: 'price', headersOn: false })), 'Commander');
});

test('the rest of the deck is grouped by the sort', () => {
  assert.equal(text(sharedDeckHeader(entry('Elf', 'Creature — Elf'), { ...base, sort: 'type' })), 'Creature');
  assert.equal(text(sharedDeckHeader(entry('Golem', 'Artifact Creature'), { ...base, sort: 'type' })), 'Creature');
  assert.equal(text(sharedDeckHeader(entry('Ring', 'Artifact'), { ...base, sort: 'type' })), 'Artifact');
  assert.equal(text(sharedDeckHeader(entry('Grove', 'Land Creature'), { ...base, sort: 'type' })), 'Land');
  assert.equal(text(sharedDeckHeader(entry('Bolt', 'Instant', 'side'), { ...base, sort: 'type' })), 'Instant');
  assert.equal(text(sharedDeckHeader(entry('Zap', 'Instant'), { ...base, sort: 'name' })), 'Z');
});

test('with no groups, only the cards under the command zone get "Deck"', () => {
  const elf = entry('Elf', 'Creature');
  assert.equal(text(sharedDeckHeader(elf, { ...base, sort: 'type', headersOn: false })), 'Deck');
  assert.equal(text(sharedDeckHeader(elf, { ...base, sort: 'price' })), 'Deck');
  assert.equal(text(sharedDeckHeader(elf, { ...base, sort: 'price', hasCommand: false })), null);
  assert.equal(text(sharedDeckHeader(entry('Side', 'Creature', 'side'), { ...base, sort: 'price' })), null);
});

test('which part a card is in', () => {
  assert.equal(partOf({ zone: 'side' }), 'side');
  assert.equal(partOf({}), 'main');
});
