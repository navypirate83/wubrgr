/* =====================================================================
   CHECKS FOR SORTING THE SHELF
   Run with:  node --test src/lib/shelfSort.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedShelfTexts, movedBy, orderBracketGroups, parseShelfSort, pickedShelfSort, shelfGroup, sortShelf, withShelfHeaders, type ShelfItem,
} from './shelfSort.ts';

const item = (id: string, name: string, more: Partial<ShelfItem> = {}): ShelfItem => ({ id, name, ...more });
const ids = (items: ShelfItem[]) => items.map((i) => i.id);

test('a page with no saved choice, or a choice it does not have, is Name', () => {
  assert.deepEqual(parseShelfSort('decks', undefined), { sort: 'name', reversed: false });
  // (No page has "My own order" any more, and Binders no cover colour sort: an old choice of either reads as Name)
  assert.deepEqual(parseShelfSort('binders', 'format'), { sort: 'name', reversed: false });
  assert.deepEqual(parseShelfSort('binders', 'mine'), { sort: 'name', reversed: false });
  assert.deepEqual(parseShelfSort('decks', 'format:r'), { sort: 'format', reversed: true });
  assert.deepEqual(parseShelfSort('decks', 'mine'), { sort: 'name', reversed: false });
  assert.deepEqual(parseShelfSort('binders', 'colour:r'), { sort: 'name', reversed: false });
});

test('name sorts A to Z ignoring symbol braces, and reverses', () => {
  const items = [item('1', 'Zebra'), item('2', '{R} Burn'), item('3', 'apple')];
  assert.deepEqual(ids(sortShelf('binders', items, 'name')), ['3', '2', '1']);
  assert.deepEqual(ids(sortShelf('binders', items, 'name:r')), ['1', '2', '3']);
});

test('most cards first, then the other way round', () => {
  const items = [item('a', 'A', { cards: 5 }), item('b', 'B', { cards: 50 }), item('c', 'C', { cards: 20 })];
  assert.deepEqual(ids(sortShelf('lists', items, 'cards')), ['b', 'c', 'a']);
  assert.deepEqual(ids(sortShelf('lists', items, 'cards:r')), ['a', 'c', 'b']);
});

test('recently opened puts the latest first; never opened goes last', () => {
  const items = [item('a', 'A', { used: 0 }), item('b', 'B', { used: 300 }), item('c', 'C', { used: 900 })];
  assert.deepEqual(ids(sortShelf('decks', items, 'used')), ['c', 'b', 'a']);
});

test('Not legal first puts the decks with a problem on top, by name inside each group', () => {
  const items = [item('a', 'Ant', { legal: true }), item('b', 'Bee', { legal: false }), item('c', 'Cat', { legal: true }), item('d', 'Dog', { legal: false })];
  assert.deepEqual(ids(sortShelf('decks', items, 'legal')), ['b', 'd', 'a', 'c']);
  assert.deepEqual(ids(sortShelf('decks', items, 'legal:r')), ['c', 'a', 'd', 'b']);
});

test('format groups together, A to Z by name inside each format', () => {
  const items = [item('1', 'Zed', { format: 'Modern' }), item('2', 'Amy', { format: 'Commander' }), item('3', 'Bob', { format: 'Modern' })];
  assert.deepEqual(ids(sortShelf('decks', items, 'format')), ['2', '3', '1']);
});

test('highest bracket first; decks with no bracket always last, even reversed', () => {
  const items = [item('a', 'A', { bracket: 2 }), item('b', 'B'), item('c', 'C', { bracket: 5 }), item('d', 'D', { bracket: 3 })];
  assert.deepEqual(ids(sortShelf('decks', items, 'bracket')), ['c', 'd', 'a', 'b']);
  assert.deepEqual(ids(sortShelf('decks', items, 'bracket:r')), ['a', 'd', 'c', 'b']);
  assert.equal(shelfGroup('decks', 'bracket', item('c', 'C', { bracket: 5 })), 'Bracket 5');
  assert.equal(shelfGroup('decks', 'bracket', item('b', 'B')), 'Not rated');
});

test('PRISM sets: most work waiting first', () => {
  const items = [item('a', 'A', { work: 0 }), item('b', 'B', { work: 31 }), item('c', 'C', { work: 14 })];
  assert.deepEqual(ids(sortShelf('prisms', items, 'work')), ['b', 'c', 'a']);
});

test('the items given are not changed', () => {
  const items = [item('b', 'B'), item('a', 'A')];
  sortShelf('binders', items, 'name');
  assert.deepEqual(ids(items), ['b', 'a']);
});

test('picking the sort in use flips it; picking another starts in its usual direction', () => {
  assert.equal(pickedShelfSort('decks', 'name', 'name'), 'name:r');
  assert.equal(pickedShelfSort('decks', 'name:r', 'name'), 'name');
  assert.equal(pickedShelfSort('decks', 'name:r', 'cards'), 'cards');
  assert.equal(pickedShelfSort('decks', 'name', 'nonsense'), 'name');
});

test('groups for header bars', () => {
  assert.equal(shelfGroup('binders', 'name', item('1', '{R} Burn')), 'R');
  assert.equal(shelfGroup('binders', 'name', item('1', '1st Deck')), '#');
  assert.equal(shelfGroup('decks', 'legal', item('1', 'X', { legal: false })), 'Not legal');
  assert.equal(shelfGroup('decks', 'format', item('1', 'X', { format: 'Modern' })), 'Modern');
  assert.equal(shelfGroup('prisms', 'work', item('1', 'X', { work: 3 })), 'Marks waiting');
  assert.equal(shelfGroup('lists', 'cards', item('1', 'X')), null);
});

test('header bars come before each new group, and not when switched off or the sort has no groups', () => {
  const items = [item('1', 'Apple'), item('2', 'Avocado'), item('3', 'Banana')];
  const rows = withShelfHeaders('lists', sortShelf('lists', items, 'name'), 'name', true);
  assert.deepEqual(rows.map((r) => (r.kind === 'header' ? `#${r.text}` : r.item.id)), ['#A', '1', '2', '#B', '3']);
  assert.equal(withShelfHeaders('lists', items, 'name', false).every((r) => r.kind === 'item'), true);
  assert.equal(withShelfHeaders('lists', items, 'cards', true).every((r) => r.kind === 'item'), true);
});

test('moving an item up or down swaps it with its neighbor and stops at the ends', () => {
  const items = [item('a', 'A'), item('b', 'B'), item('c', 'C')];
  assert.deepEqual(ids(movedBy(items, 'b', -1)), ['b', 'a', 'c']);
  assert.deepEqual(ids(movedBy(items, 'b', 1)), ['a', 'c', 'b']);
  assert.deepEqual(ids(movedBy(items, 'a', -1)), ['a', 'b', 'c']);
  assert.deepEqual(ids(movedBy(items, 'c', 1)), ['a', 'b', 'c']);
  assert.deepEqual(ids(movedBy(items, 'zzz', 1)), ['a', 'b', 'c']);
});

test('the texts the server may accept', () => {
  assert.ok(allowedShelfTexts('decks').includes('legal:r'));
  assert.ok(!allowedShelfTexts('decks').includes('mine'));
  assert.ok(!allowedShelfTexts('binders').includes('colour'));
  assert.ok(!allowedShelfTexts('binders').includes('format'));
});

test('Binders and Lists offer Name, Recently opened, Newest, Value, Cards and Icon, and a binder with no value yet goes last', () => {
  const items = [item('a', 'A', { value: 5, made: 10, cards: 3 }), item('b', 'B', { value: 50, made: 30, cards: 9 }), item('c', 'C', { made: 20 })];
  assert.deepEqual(ids(sortShelf('binders', items, 'value')), ['b', 'a', 'c']);
  assert.deepEqual(ids(sortShelf('binders', items, 'made')), ['b', 'c', 'a']);
  assert.deepEqual(ids(sortShelf('binders', items, 'cards')), ['b', 'a', 'c']);
  assert.deepEqual(ids(sortShelf('binders', items, 'value:r')), ['c', 'a', 'b']);
});

test('Icon: mana symbols first, then set symbols by set code, then binders with no symbol', () => {
  const items = [
    item('none', 'None'), item('mh3', 'MH3', { symbol: 'set:mh3' }), item('u', 'U', { symbol: 'U' }), item('lea', 'LEA', { symbol: 'set:lea' }), item('w', 'W', { symbol: 'W' }),
  ];
  assert.deepEqual(ids(sortShelf('binders', items, 'icon')), ['w', 'u', 'lea', 'mh3', 'none']);
  assert.equal(shelfGroup('binders', 'icon', items[1]), 'Set symbols');
  assert.equal(shelfGroup('binders', 'icon', items[0]), 'No symbol');
});

test('Binders and Lists have exactly the same sorts', () => {
  assert.deepEqual(allowedShelfTexts('binders'), allowedShelfTexts('lists'));
  assert.ok(allowedShelfTexts('binders').includes('used'));
});

// Shared things come first in the order they were shared; the rest follow by name, also when flipped
test('the Shared sort', () => {
  const items = [
    { id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta', shared: 200 }, { id: 'c', name: 'Cat' }, { id: 'd', name: 'Dog', shared: 100 },
  ];
  assert.equal(sortShelf('binders', items, 'sharing').map((i) => i.id).join(''), 'dbac');
  assert.equal(sortShelf('lists', items, 'sharing:r').map((i) => i.id).join(''), 'bdac');
  assert.equal(shelfGroup('decks', 'sharing', items[1]), 'Shared');
  assert.equal(shelfGroup('decks', 'sharing', items[0]), 'Not shared');
});

// A comment for a beginner: when decks are sorted by format, the bracket groups must come out highest first
// with "Not rated" last, whatever order the decks (and their names) happen to be in.
test('bracket groups go highest first, Not rated last, whatever the decks are called', () => {
  assert.deepEqual(orderBracketGroups(['Bracket 2', 'Not rated', 'Bracket 4', 'Bracket 3']), ['Bracket 4', 'Bracket 3', 'Bracket 2', 'Not rated']);
  assert.deepEqual(orderBracketGroups(['Bracket 4', 'Bracket 2']), ['Bracket 4', 'Bracket 2']);
});
