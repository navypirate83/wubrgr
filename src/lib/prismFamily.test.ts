/* =====================================================================
   CHECKS FOR PRISM COMMANDER FAMILIES
   Run with:  node --test src/lib/prismFamily.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { alreadyPinned, commanderGroups, familyCounts } from './prismFamily.ts';
import type { Deck } from './deckStorage.ts';
import type { PrismSet } from './prismStorage.ts';

// A tiny deck: the commander in the command zone, the rest in the main deck
const deck = (id: string, commander: string, main: string[], extra: Record<string, unknown>[] = []): Deck =>
  ({
    id, name: id, format: 'commander', bracket: 2, createdAt: 0, updatedAt: 0,
    cards: [
      { name: commander, zone: 'command', count: 1 },
      ...main.map((name) => ({ name, count: 1 })),
      ...extra,
    ],
  }) as unknown as Deck;

const set = (ids: string[], pins: PrismSet['pins'] = []): PrismSet => ({
  id: 's', name: 'Set', corner: 1, pins, names: {}, editedAt: 0, scrape: {}, painted: {},
  decks: ids.map((deckId, i) => ({ deckId, slot: i + 1 })),
});

const decks = [
  deck('b2', 'Lara Croft', ['Sol Ring', 'Forest', 'Llanowar Elves']),
  deck('b3', 'Lara Croft', ['Sol Ring', 'Forest', 'Rhystic Study']),
  deck('b4', 'lara croft', ['Sol Ring', 'Forest', 'Mana Crypt'], [{ name: 'Beast Within', zone: 'side', count: 1 }]),
  deck('xan', 'Xan', ['Sol Ring']),
];

test('a commander that leads two or more decks of the set is found, by name whatever the capital letters', () => {
  const groups = commanderGroups(set(['b2', 'b3', 'b4', 'xan']), decks);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'lara croft');
  assert.deepEqual(groups[0].deckIds, ['b2', 'b3', 'b4']);
});

test('a commander that leads only one deck is not a family, and a deck outside the set is not looked at', () => {
  assert.equal(commanderGroups(set(['b2', 'xan']), decks).length, 0);
  assert.equal(commanderGroups(set(['b3', 'b4']), decks).length, 1);
  assert.deepEqual(commanderGroups(set(['b3', 'b4']), decks)[0].deckIds, ['b3', 'b4']);
});

test('a commander kept to one deck by a pin counts as already answered', () => {
  const group = commanderGroups(set(['b2', 'b3', 'b4']), decks)[0];
  assert.equal(alreadyPinned(set(['b2', 'b3', 'b4']), group), false);
  assert.equal(alreadyPinned(set(['b2', 'b3', 'b4'], [{ deckId: 'b3', key: 'lara croft' }]), group), true);
  // A pin on a different card, or in a deck outside the family, does not count
  assert.equal(alreadyPinned(set(['b2', 'b3', 'b4'], [{ deckId: 'b3', key: 'sol ring' }]), group), false);
});

test('the family counts the cards all the decks play (the shell) and the cards only one deck plays; the sideboard is left out', () => {
  const group = commanderGroups(set(['b2', 'b3', 'b4']), decks)[0];
  const counts = familyCounts(group, decks);
  // Lara Croft, Sol Ring and Forest are in all three
  assert.equal(counts.shell, 3);
  // Each deck has one card only it plays (the Beast Within in the sideboard doesn't count)
  assert.deepEqual(counts.only, [
    { deckId: 'b2', count: 1 },
    { deckId: 'b3', count: 1 },
    { deckId: 'b4', count: 1 },
  ]);
});
