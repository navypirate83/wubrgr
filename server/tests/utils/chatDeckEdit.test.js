/* =====================================================================
   TESTS: THE RULES FOR CHANGING A DECK FROM CHAT (no database)
   The promises: a card taken out is moved, never lost; copies of one
   printing in one place stay one entry; "do I own it" counts the binders by
   card name; the deck's card rule refuses what it should; and a card made
   here carries the same notes the app would save.
   ===================================================================== */

import {
  asCommander, cardFromBinder, cardFromCopy, cardFromPrint, cardToAdd, checkRules, copiesIn, missingCards, ownMark, ownedIndex,
  pairingsOf, plainCard, poolRefusal, putCopies, readRules, takeCopies,
} from '../../utils/chatDeckEdit.js';
import { validateDeckCard } from '../../utils/validate.js';

const IMAGE = 'https://cards.scryfall.io/normal/front/0/0/00000000-0000-0000-0000-000000000000.jpg';
const card = (name, extra = {}) => ({ name, set: 'cmm', number: '1', face: 0, image: IMAGE, lang: 'en', count: 1, foil: false, zone: null, slot: null, manaCost: '', typeLine: '', added: null, extra: null, ...extra });
const total = (cards) => cards.reduce((sum, one) => sum + one.count, 0);

const SOL_RING = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Sol Ring', set: 'CMM', set_name: 'Commander Masters', collector_number: '400', rarity: 'uncommon',
  mana_cost: '{1}', cmc: 1, colors: [], color_identity: [], type_line: 'Artifact', released_at: '2023-08-04',
  image_uris: { normal: 'https://cards.scryfall.io/normal/front/a/a/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg' },
};

test('taking cards out never loses a copy, and looks in the zones in the order asked', () => {
  const deck = [card('Shock', { count: 3 }), card('Shock', { count: 2, zone: 'side' }), card('Opt')];
  const some = takeCopies(deck, 'shock', 4, ['main', 'side']);
  expect(total(some.taken)).toBe(4);
  expect(total(some.cards) + total(some.taken)).toBe(total(deck));
  // All three main-deck copies went first, then one from the sideboard
  expect(some.taken.map((one) => [one.zone, one.count])).toEqual([[null, 3], ['side', 1]]);
  expect(copiesIn(some.cards, 'Shock', ['side'])).toBe(1);
  // No count: every copy. A card that isn't there: nothing taken, nothing changed.
  expect(total(takeCopies(deck, 'Shock', undefined, ['main', 'side']).taken)).toBe(5);
  expect(takeCopies(deck, 'Nope', 1, ['main']).taken).toEqual([]);
  expect(takeCopies(deck, 'Nope', 1, ['main']).cards).toEqual(deck);
  // The command zone is never reached unless asked for
  expect(takeCopies([card('Krenko', { zone: 'command', slot: 0 })], 'Krenko', 1, ['main', 'side', 'maybe']).taken).toEqual([]);
});

test('putting a card somewhere joins the same printing there and keeps other printings apart', () => {
  let deck = [card('Shock', { zone: 'maybe' })];
  deck = putCopies(deck, card('Shock', { count: 2 }), 'maybe');
  expect(deck).toHaveLength(1);
  expect(deck[0].count).toBe(3);
  deck = putCopies(deck, card('Shock', { set: 'm21', number: '9' }), 'maybe');
  expect(deck).toHaveLength(2);
  // Into the main deck: no zone at all, as the app saves it
  expect(putCopies([], card('Opt', { zone: 'maybe' }), 'main')[0].zone).toBeNull();
});

test('a two-sided card is found by its whole name or either half', () => {
  const deck = [card('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki')];
  expect(copiesIn(deck, 'fable of the mirror-breaker', ['main'])).toBe(1);
  expect(copiesIn(deck, 'Reflection of Kiki-Jiki', ['main'])).toBe(1);
  expect(copiesIn(deck, 'Fable', ['main'])).toBe(0);
});

test('owning is counted from the binders by card name, and the printing is compared too', () => {
  const binders = [
    { ...card('Sol Ring', { count: 2 }), binder: 'b1' },
    { ...card('Sol Ring', { set: 'c21', number: '263' }), binder: 'b2' },
    { ...card('Opt', { foil: true }), binder: 'b2' },
  ];
  const owned = ownedIndex(binders);
  expect(owned.get('sol ring').copies).toBe(3);
  expect(ownMark(card('Sol Ring'), owned)).toBe('yes');
  expect(ownMark(card('Sol Ring', { set: 'lea', number: '270' }), owned)).toBe('other');
  // The non-foil Opt is the same card in another finish: owned, but not this printing
  expect(ownMark(card('Opt'), owned)).toBe('other');
  expect(ownMark(card('Shock'), owned)).toBe('no');
  // Only one binder counted
  expect(ownedIndex(binders, ['b2']).get('sol ring').copies).toBe(1);

  const deck = [card('Sol Ring', { count: 4 }), card('Opt'), card('Shock', { count: 2 }), card('Maybe Card', { zone: 'maybe' }), card('Krenko', { zone: 'command', slot: 0 })];
  const { missing, otherPrinting } = missingCards(deck, owned);
  expect(missing.map((one) => [one.name, one.need, one.have, one.short])).toEqual([['Sol Ring', 4, 3, 1], ['Shock', 2, 0, 2], ['Krenko', 1, 0, 1]]);
  expect(otherPrinting).toEqual(['Opt']);
});

test('the deck\'s rules are checked, and what is left out stays as it was', () => {
  const mine = new Set(['b1', 'b2']);
  expect(readRules(undefined)).toEqual({ pool: 'any', binders: [], budget: null, freeBasics: true });
  expect(checkRules({ pool: 'owned', budget: 99.999 }, {}, mine).value).toEqual({ pool: 'owned', binders: [], budget: 100, freeBasics: true });
  // Naming binders means "only those binders"
  expect(checkRules({ binders: ['b1'] }, {}, mine).value).toEqual({ pool: 'binders', binders: ['b1'], budget: null, freeBasics: true });
  // The budget alone leaves the card rule alone, and null clears it
  expect(checkRules({ budget: null }, { pool: 'binders', binders: ['b2'], budget: 50 }, mine).value).toEqual({ pool: 'binders', binders: ['b2'], budget: null, freeBasics: true });
  expect(checkRules({ pool: 'any' }, { pool: 'binders', binders: ['b2'] }, mine).value.binders).toEqual([]);
  for (const bad of [{ pool: 'everything' }, { binders: ['someone-elses'] }, { pool: 'binders' }, { budget: -5 }, { budget: 'lots' }, { binders: 'b1' }]) {
    expect(checkRules(bad, {}, mine).error).toBeTruthy();
  }
  expect(checkRules('nope', {}, mine).error).toBeTruthy();
});

test('the card rule refuses a card that is not owned, or more copies than are owned', () => {
  const pool = ownedIndex([{ ...card('Sol Ring', { count: 2 }), binder: 'b1' }]);
  const owned = { pool: 'owned', binders: [], budget: null };
  expect(poolRefusal({ pool: 'any', binders: [], budget: null }, pool, 'Shock', 4, 0, false)).toBeNull();
  expect(poolRefusal(owned, pool, 'Shock', 1, 0, false)).toContain('not in your binders');
  expect(poolRefusal(owned, pool, 'Sol Ring', 2, 0, false)).toBeNull();
  expect(poolRefusal(owned, pool, 'Sol Ring', 1, 2, false)).toContain('only 2');
  // The maybe board only needs one owned copy
  expect(poolRefusal(owned, pool, 'Sol Ring', 5, 2, true)).toBeNull();
  expect(poolRefusal({ pool: 'binders', binders: ['b9'], budget: null }, new Map(), 'Sol Ring', 1, 0, false)).toContain('the chosen binder');
});

test('a card made from a looked-up card carries the app\'s notes and passes the server\'s own card check', () => {
  const made = cardFromPrint(SOL_RING, 2, new Date('2026-12-17T08:00:00Z'));
  expect(made).toMatchObject({ name: 'Sol Ring', set: 'cmm', number: '400', count: 2, foil: false, manaCost: '{1}', typeLine: 'Artifact', zone: null });
  expect(made.extra).toMatchObject({ 'Set name': 'Commander Masters', Rarity: 'uncommon', Colors: 'C', Type: 'Artifact', 'Mana value': '1', Released: '2023-08-04', 'Mana cost': '{1}', 'Color identity': 'C' });
  expect(validateDeckCard({ ...made, added: made.added.toISOString(), zone: undefined, slot: undefined }).error).toBeUndefined();
  // A two-sided card: the front's picture, cost and type; a card with no picture gets the card back
  const twoSided = cardFromPrint({ name: 'A // B', set: 'neo', collector_number: '141', color_identity: ['R'], card_faces: [
    { name: 'A', mana_cost: '{2}{R}', type_line: 'Enchantment — Saga', colors: ['R'], image_uris: { normal: 'https://cards.scryfall.io/normal/front/a.jpg' } },
    { name: 'B', mana_cost: '', type_line: 'Enchantment Creature', colors: ['R'], image_uris: { normal: 'https://cards.scryfall.io/normal/back/b.jpg' } },
  ] });
  expect(twoSided).toMatchObject({ image: 'https://cards.scryfall.io/normal/front/a.jpg', manaCost: '{2}{R}', typeLine: 'Enchantment — Saga' });
  expect(twoSided.extra['Color identity']).toBe('R');
  expect(cardFromPrint({ name: 'No Picture', set: 'x', collector_number: '1', image_status: 'missing' }).image).toContain('backs.scryfall.io');
});

test('the printing the person owns is used when that is clear, with the binder card\'s own notes kept', () => {
  const binderCard = { ...card('Sol Ring', { set: 'c21', number: '263', foil: true, extra: { Condition: 'LP', 'Set name': 'Commander 2021' } }), binder: 'b1', page: 3, pocket: 4 };
  const everything = ownedIndex([binderCard]);
  const any = { pool: 'any', binders: [], budget: null };
  const picked = cardToAdd(SOL_RING, 1, any, everything, everything);
  expect(picked).toMatchObject({ set: 'c21', number: '263', foil: true, manaCost: '{1}', typeLine: 'Artifact' });
  expect(picked.extra).toMatchObject({ Condition: 'LP', 'Set name': 'Commander 2021', Colors: 'C', 'Color identity': 'C' });
  // Nothing of the binder's own bookkeeping comes along
  expect(picked.page).toBeUndefined();
  expect(picked.binder).toBeUndefined();
  // Two owned printings and no rule: Scryfall's printing (the app then marks it for the person to pick one)
  const two = ownedIndex([binderCard, { ...card('Sol Ring'), binder: 'b1' }]);
  expect(cardToAdd(SOL_RING, 1, any, two, two).number).toBe('400');
  // With an "owned" rule the owned printing is always used
  expect(cardToAdd(SOL_RING, 1, { pool: 'owned', binders: [], budget: null }, two, two).set).toBe('c21');
  // A binder card with a great many notes never goes past the limit of 20
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Note ${i}`, 'x']));
  expect(Object.keys(cardFromBinder({ ...binderCard, extra: many }, SOL_RING).extra).length).toBeLessThanOrEqual(20);
});

test('a commander is one copy in its spot, with what its abilities allow saved with it', () => {
  const partner = { ...SOL_RING, name: 'Thrasios, Triton Hero', keywords: ['Partner'], oracle_text: 'Partner (You can have two commanders if both have partner.)', color_identity: ['G', 'U'] };
  expect(pairingsOf(partner)).toEqual([{ kind: 'partner' }]);
  expect(pairingsOf({ ...partner, keywords: ['Partner with'], oracle_text: 'Partner with Pir, Imaginative Rascal (When this enters...)' })).toEqual([{ kind: 'partner-with', value: 'Pir, Imaginative Rascal' }]);
  expect(pairingsOf({ ...partner, keywords: ['Choose a background'], oracle_text: 'Choose a Background' })).toEqual([{ kind: 'background' }]);
  expect(pairingsOf(SOL_RING)).toEqual([]);
  const placed = asCommander(cardFromPrint(partner, 3), partner, 1);
  expect(placed).toMatchObject({ zone: 'command', slot: 1, count: 1 });
  expect(placed.extra).toMatchObject({ Pairing: '[{"kind":"partner"}]', 'Color identity': 'UG' });
});

test('a saved copy of a card comes back ready to be written again', () => {
  const row = { ...card('Opt', { added: new Date('2026-12-01T00:00:00Z') }), id: 'x'.repeat(24), owner: 'o', deck: 'd', position: 7, createdAt: new Date(), updatedAt: new Date() };
  const plain = plainCard(row);
  expect(Object.keys(plain)).not.toEqual(expect.arrayContaining(['id', 'owner', 'deck', 'position', 'createdAt', 'updatedAt']));
  const back = cardFromCopy(JSON.parse(JSON.stringify(plain)));
  expect(back.added).toEqual(new Date('2026-12-01T00:00:00Z'));
  expect(cardFromCopy({ ...plain, added: null }).added).toBeNull();
});
