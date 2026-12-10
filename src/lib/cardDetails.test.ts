/* =====================================================================
   TESTS: A DECK CARD'S COLOR IDENTITY (lib/cardDetails.ts)
   A card saved as colorless passes every deck's color rule, so an
   unknown identity must never be saved as "C".
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { identityNote, identityToSave } from './cardDetails.ts';
import type { ScryfallCard } from './scryfall.ts';

const card = (color_identity?: string[]) => ({ color_identity }) as unknown as ScryfallCard;

test('a known identity is written in W U B R G order, an empty one is C', () => {
  assert.equal(identityNote(card(['B', 'U'])), 'UB');
  assert.equal(identityNote(card([])), 'C');
});

test('an identity the card came without is saved as nothing, never as colorless', () => {
  assert.equal(identityNote(card(undefined)), '');
});

test('a card saved as colorless that has colors is corrected, from its printing or else from its colors', () => {
  assert.equal(identityToSave('C', 'B', card(['B'])), 'B');
  assert.equal(identityToSave('C', 'B', card(undefined)), 'B');
  assert.equal(identityToSave(undefined, 'WU', card(undefined)), 'WU');
});

test('nothing changes when the saved identity is already right or cannot be known', () => {
  assert.equal(identityToSave('C', 'C', card([])), null);
  assert.equal(identityToSave('B', 'B', card(['B'])), null);
  assert.equal(identityToSave('C', 'C', card(undefined)), null);
  assert.equal(identityToSave(undefined, undefined, card(undefined)), null);
});

test('a colorless-looking card whose printing says it has a color identity (a land) is corrected', () => {
  assert.equal(identityToSave('C', 'C', card(['B', 'G'])), 'BG');
});
