/* =====================================================================
   CHECKS FOR THE "CARDS TO GET" LIST
   Run with:  node --test src/lib/cardsToGet.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { cardsToGet, cardsToGetText, isBasicLand } from './cardsToGet.ts';
import type { DeckCard } from './deckStorage.ts';
import type { Mark } from './deckOwnership.ts';

const card = (name: string, set: string, number: string, count: number, more: Partial<DeckCard> = {}): DeckCard =>
  ({ name, set, number, count, face: 0, image: '', lang: 'en', foil: false, manaCost: '', typeLine: 'Artifact', ...more }) as DeckCard;

// A pretend deck: two cards you don't own, a version you don't own, a card you own, a basic land and a maybe-board card
const CARDS: DeckCard[] = [
  card('Cyclonic Rift', 'cmm', '84', 2, { typeLine: 'Instant' }),
  card('Mana Crypt', 'sld', '1001', 1),
  card('Sol Ring', 'cmm', '400', 1),
  card('Arcane Signet', 'cmm', '370', 1),
  card('Island', 'mdd', '294', 8, { typeLine: 'Basic Land — Island' }),
  card('Doubling Season', '2x2', '138', 1, { zone: 'maybe' }),
];
const MARKS: Mark[] = ['card', 'card', 'printing', false, 'card', 'card'];
const PRICE = [22.5, 142, 1.5, 1.2, 0.1, 58.4];
const base = { eachOf: (i: number) => PRICE[i], haveOf: () => 'you own MB1 #1' };

test('only cards you do not own are listed, dearest first, with basic lands and the maybe board left out', () => {
  const need = cardsToGet(CARDS, MARKS, { ...base, includeVersions: false, leaveOutBasics: true });
  assert.deepEqual(need.lines.map((l) => l.name), ['Mana Crypt', 'Cyclonic Rift']);
  assert.equal(need.copies, 3);
  assert.equal(need.total, 187);          // 142 + 2 x 22.50
  assert.equal(need.basicsLeftOut, 8);
  assert.equal(need.unpriced, 0);
});

test('versions are added after the cards when asked for, with which one you own', () => {
  const need = cardsToGet(CARDS, MARKS, { ...base, includeVersions: true, leaveOutBasics: true });
  assert.deepEqual(need.lines.map((l) => [l.name, l.kind]), [['Mana Crypt', 'card'], ['Cyclonic Rift', 'card'], ['Sol Ring', 'printing']]);
  assert.equal(need.lines[2].have, 'you own MB1 #1');
  assert.equal(need.copies, 4);
  assert.equal(need.total, 188.5);
});

test('basic lands come back when they are not left out', () => {
  const need = cardsToGet(CARDS, MARKS, { ...base, includeVersions: false, leaveOutBasics: false });
  assert.deepEqual(need.lines.map((l) => l.name), ['Mana Crypt', 'Cyclonic Rift', 'Island']);
  assert.equal(need.basicsLeftOut, 0);
  assert.equal(need.copies, 11);
});

test('a card with no price shows no price and is not added into the total', () => {
  const need = cardsToGet(CARDS, MARKS, { ...base, eachOf: (i) => (i === 1 ? null : PRICE[i]), includeVersions: false, leaveOutBasics: true });
  assert.equal(need.unpriced, 1);
  assert.equal(need.total, 45);
  assert.equal(need.lines[need.lines.length - 1].name, 'Mana Crypt');   // no price: last
  const none = cardsToGet(CARDS, MARKS, { ...base, eachOf: () => null, includeVersions: false, leaveOutBasics: true });
  assert.equal(none.total, null);
});

test('owning everything gives an empty list', () => {
  const need = cardsToGet(CARDS, CARDS.map(() => false as Mark), { ...base, includeVersions: true, leaveOutBasics: true });
  assert.deepEqual(need, { lines: [], copies: 0, total: null, unpriced: 0, basicsLeftOut: 0 });
});

test('the copied text is names only, or with the set and number (and a foil mark)', () => {
  const need = cardsToGet(CARDS, MARKS, { ...base, includeVersions: true, leaveOutBasics: true });
  assert.equal(cardsToGetText(need.lines, false), '1 Mana Crypt\n2 Cyclonic Rift\n1 Sol Ring');
  assert.equal(cardsToGetText(need.lines, true), '1 Mana Crypt (SLD) 1001\n2 Cyclonic Rift (CMM) 84\n1 Sol Ring (CMM) 400');
  assert.equal(cardsToGetText([{ ...need.lines[0], foil: true }], true), '1 Mana Crypt (SLD) 1001 *F*');
  assert.equal(cardsToGetText([], true), '');
});

test('basic lands are recognised by their type line', () => {
  assert.equal(isBasicLand({ typeLine: 'Basic Land — Island' }), true);
  assert.equal(isBasicLand({ typeLine: 'Basic Snow Land — Forest' }), true);
  assert.equal(isBasicLand({ typeLine: 'Land' }), false);
  assert.equal(isBasicLand({}), false);
});
