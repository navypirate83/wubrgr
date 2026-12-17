/* =====================================================================
   TESTS: THE CARD SEARCH BEHIND THE CHAT DOOR (utils/mcpSearch.js)
   How colors are understood, which cards fit, grouping the same printing into
   one line with every place it is, and the 50-card limit.
   ===================================================================== */

import { MAX_RESULTS, colorsAsked, fits, searchCollection } from '../../utils/mcpSearch.js';

const card = (name, extra = {}) => ({ kind: 'binder', place: 'Box', name, set: 'abc', number: '1', count: 1, foil: false, extra: {}, ...extra });

test('colors are understood as words or letters', () => {
  expect(colorsAsked('red')).toEqual(['R']);
  expect(colorsAsked('White and Blue')).toEqual(['W', 'U']);
  expect(colorsAsked('wu')).toEqual(['W', 'U']);
  expect(colorsAsked('colorless')).toEqual(['C']);
  expect(colorsAsked('purple')).toBeNull();
  expect(colorsAsked('')).toBeNull();
});

test('a card must include every color asked, and an unsaved detail is "unknown"', () => {
  const gold = card('Gold', { extra: { Colors: 'WU', Type: 'Creature', Rarity: 'rare' } });
  expect(fits(gold, { colors: ['W'] })).toBe('yes');
  expect(fits(gold, { colors: ['W', 'R'] })).toBe('no');
  expect(fits(gold, { colors: ['C'] })).toBe('no');
  expect(fits(gold, { rarity: 'RARE', type: 'creat' })).toBe('yes');
  expect(fits(card('Bare'), { colors: ['W'] })).toBe('unknown');
  // A list or deck card's own type line is used when no note is saved
  expect(fits(card('Typed', { typeLine: 'Land' }), { type: 'land' })).toBe('yes');
});

test('the same printing is one line that lists every place, and a long result is cut at 50', () => {
  const two = [card('Sol Ring', { count: 2 }), card('Sol Ring', { kind: 'deck', place: 'Krenko', zone: 'side' })];
  const out = searchCollection(two, {});
  expect(out).toContain('1 card found');
  expect(out).toContain('2 in binder "Box"; 1 in deck "Krenko" (sideboard)');
  const many = Array.from({ length: 70 }, (_, i) => card(`Card ${String(i).padStart(2, '0')}`, { number: String(i) }));
  const long = searchCollection(many, {});
  expect(long).toContain('70 cards found, showing the first 50');
  expect(long.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(MAX_RESULTS);
});
