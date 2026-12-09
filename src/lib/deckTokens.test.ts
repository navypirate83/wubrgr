/* =====================================================================
   TESTS: THE TOKENS A DECK NEEDS
   Run with:  node --test src/lib/deckTokens.test.ts
   The cards' texts below are the real texts from Scryfall (checked 2026-12-09).
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { asksFor, buildTokenList, lookupsFor, summaryOf, type TokensFound } from './deckTokens.ts';

// A made-up printing with just what the token code looks at
type Part = { id: string; component: string; name: string; type_line: string };
const printing = (name: string, text: string, parts: Part[] = []) => ({ id: name, name, oracle_text: text, all_parts: parts, set: 'abc' }) as never;
const token = (id: string, name: string, set: string, extra: object = {}) => ({ id, name, set, set_name: `${set} tokens`, type_line: 'Token Creature', colors: [], ...extra }) as never;

const pyromancer = printing('Young Pyromancer', 'Whenever you cast an instant or sorcery spell, create a 1/1 red Elemental creature token.', [{ id: 'elem', component: 'token', name: 'Elemental', type_line: 'Token Creature — Elemental' }]);
const swarm = printing('Scute Swarm', "Landfall — Whenever a land you control enters, create a 1/1 green Insect creature token. If you control six or more lands, create a token that’s a copy of this creature instead.",
  [{ id: 'copy', component: 'token', name: 'Copy', type_line: 'Token' }, { id: 'bug', component: 'token', name: 'Insect', type_line: 'Token Creature — Insect' }]);
const talent = printing("Caretaker's Talent", "Whenever you create a token, put a +1/+1 counter on it. Then create a token that's a copy of target token you control.", []);
const garth = printing('Garth One-Eye', "{T}: Choose a card name that hasn't been chosen from among Disenchant, Braingeyser, Terror, Shivan Dragon, Regrowth, and Black Lotus. Create a copy of the card with the chosen name. You may cast the copy. (You still pay its costs.)");
const vault = printing('Treasure Vault', '{T}, Sacrifice this land: Create X Treasure tokens.');
const sacrifice = printing('Greedy Goblin', 'Sacrifice a Treasure token: Draw a card.');
const zombie = printing('Cemetery Reaper', 'At the beginning of your end step, create a 2/2 black Zombie creature token.');
const twincast = printing('Twincast', 'Copy target instant or sorcery spell. You may choose new targets for the copy.');

test('a linked token is found by its link', () => {
  assert.deepEqual(asksFor(pyromancer), [{ kind: 'linked', id: 'elem', name: 'Elemental' }]);
});

test('Scute Swarm gives a copy of itself and its linked Insect', () => {
  assert.deepEqual(asksFor(swarm), [
    { kind: 'copy', what: 'itself', linkedId: 'copy' },
    { kind: 'linked', id: 'bug', name: 'Insect' },
  ]);
});

test('a copy of a token you control', () => {
  assert.deepEqual(asksFor(talent), [{ kind: 'copy', what: 'a token you control', linkedId: undefined }]);
});

test('Garth One-Eye copies the cards in his list', () => {
  assert.deepEqual(asksFor(garth), [{ kind: 'copy', what: '', linkedId: undefined, named: ['Disenchant', 'Braingeyser', 'Terror', 'Shivan Dragon', 'Regrowth', 'Black Lotus'] }]);
});

test('with no link, a plain token comes from its name, but only when the card creates it', () => {
  assert.deepEqual(asksFor(vault), [{ kind: 'named', name: 'Treasure' }]);
  assert.deepEqual(asksFor(sacrifice), []);
});

test('with no link, a described token is searched for by name, size and color', () => {
  assert.deepEqual(asksFor(zombie), [{ kind: 'made', label: '2/2 black Zombie', search: '!"Zombie" pow=2 tou=2 c=b' }]);
});

test('a card that only copies spells makes no token', () => {
  assert.deepEqual(asksFor(twincast), []);
});

// What the lookups would have found for these cards
const found: TokensFound = {
  byId: new Map([
    ['elem', token('elem', 'Elemental', 'ttdc', { power: '1', toughness: '1', colors: ['R'] })],
    ['copy', token('copy', 'Copy', 'tsld', { type_line: 'Token' })],
    ['bug', token('bug', 'Insect', 'tsld', { power: '1', toughness: '1', colors: ['G'] })],
  ]),
  newest: new Map([
    ['named:Treasure', token('treasure', 'Treasure', 'tnew', { type_line: 'Token Artifact — Treasure' })],
    ['named:Copy', token('copy2', 'Copy', 'tnew', { type_line: 'Token' })],
    ['made:!"Zombie" pow=2 tou=2 c=b', token('zom', 'Zombie', 'tfdn', { power: '2', toughness: '2', colors: ['B'] })],
  ]),
  cards: new Map([
    ['disenchant', { type_line: 'Instant' }], ['braingeyser', { type_line: 'Sorcery' }], ['terror', { type_line: 'Instant' }],
    ['shivan dragon', { type_line: 'Creature — Dragon' }], ['regrowth', { type_line: 'Sorcery' }], ['black lotus', { type_line: 'Artifact' }],
  ] as never),
};
const deck = [
  { name: 'Young Pyromancer', print: pyromancer }, { name: 'Scute Swarm', print: swarm }, { name: "Caretaker's Talent", print: talent },
  { name: 'Garth One-Eye', print: garth }, { name: 'Treasure Vault', print: vault }, { name: 'Cemetery Reaper', print: zombie }, { name: 'Twincast', print: twincast },
];

test('the list has each token once, with every card that makes it', () => {
  const list = buildTokenList(deck, found, true);
  assert.deepEqual(list.rows.map((row) => row.name), ['Copy', 'Elemental', 'Insect', 'Treasure', 'Zombie']);
  const copy = list.rows[0];
  // Copies show only permanents: Garth's list is cut down to Shivan Dragon and Black Lotus
  assert.deepEqual(copy.copyLines, ['Scute Swarm copies itself', "Caretaker's Talent copies a token you control", 'Garth One-Eye copies Shivan Dragon or Black Lotus']);
  // Scryfall's own Copy token for Scute Swarm is the picture
  assert.equal(copy.card.set, 'tsld');
  assert.equal(list.rows[1].setName, 'ttdc tokens');
  assert.deepEqual(list.missing, []);
});

test('a token no card exists for goes on its own list', () => {
  const none: TokensFound = { ...found, newest: new Map([['made:!"Zombie" pow=2 tou=2 c=b', null]]) };
  const list = buildTokenList([{ name: 'Cemetery Reaper', print: zombie }], none, true);
  assert.deepEqual(list.rows, []);
  assert.deepEqual(list.missing, [{ key: '2/2 black Zombie', summary: '2/2 black Zombie', makers: ['Cemetery Reaper'] }]);
});

test('the same token from two sets is one row when merged, two when not', () => {
  const other = printing('Other Maker', 'Create a Treasure token.');
  const both = [{ name: 'Treasure Vault', print: vault }, { name: 'Other Maker', print: other }];
  const two: TokensFound = { ...found, newest: new Map([['named:Treasure', token('treasure', 'Treasure', 'tnew', { type_line: 'Token Artifact — Treasure' })]]) };
  assert.equal(buildTokenList(both, two, true).rows.length, 1);
  assert.deepEqual(buildTokenList(both, two, true).rows[0].makers, ['Treasure Vault', 'Other Maker']);
  // Each of these is looked up the same way, so with the merge off they share a set and still share a row
  assert.equal(buildTokenList(both, two, false).rows.length, 1);
  // A card whose token is linked to ITS OWN set's version gets a row for that set
  const linked = printing('Dockside', 'Create a Treasure token.', [{ id: 'dt', component: 'token', name: 'Treasure', type_line: 'Token Artifact — Treasure' }]);
  const byId = new Map([['dt', token('dt', 'Treasure', 'dm22', { type_line: 'Token Artifact — Treasure' })]]);
  const mixed = [{ name: 'Dockside', print: linked }, { name: 'Treasure Vault', print: vault }];
  assert.equal(buildTokenList(mixed, { ...two, byId }, true).rows.length, 1);
  assert.equal(buildTokenList(mixed, { ...two, byId }, false).rows.length, 2);
});

test('what to look up: ids, searches and names', () => {
  const need = lookupsFor(deck);
  assert.deepEqual(need.ids.sort(), ['bug', 'copy', 'elem']);
  assert.deepEqual([...need.searches.keys()].sort(), ['made:!"Zombie" pow=2 tou=2 c=b', 'named:Copy', 'named:Treasure']);
  assert.equal(need.names.length, 6);
});

test('a token is described in a few words', () => {
  assert.equal(summaryOf(token('x', 'Elemental', 's', { power: '1', toughness: '1', colors: ['R'] })), '1/1 red');
  assert.equal(summaryOf(token('x', 'Treasure', 's', { type_line: 'Token Artifact — Treasure' })), 'artifact');
  assert.equal(summaryOf(token('x', 'Thopter', 's', { power: '1', toughness: '1' })), '1/1 colorless');
  assert.equal(summaryOf(token('x', 'Chandra Emblem', 's', { type_line: 'Emblem — Chandra' })), 'emblem');
});
