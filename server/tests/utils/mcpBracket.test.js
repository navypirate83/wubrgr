/* =====================================================================
   TESTS: THE POWER BRACKET FOR THE CHAT DOOR (utils/mcpBracket.js and utils/gameChangers.js)
   The floors, the chosen bracket, what doesn't count, the Game Changers list
   (weekly, older copy on failure), and that the rule still matches the app's.
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { BRACKET_NAMES, FAST_MANA, bracketAnswer, bracketOf, lowestBracket } from '../../utils/mcpBracket.js';
import { createGameChangers } from '../../utils/gameChangers.js';

const card = (name, extra = {}) => ({ name, count: 1, zone: null, ...extra });
const changer = (name) => ['rhystic study', 'smothering tithe'].includes(name.toLowerCase());

test('the floors are the app\'s', () => {
  expect([0, 1, 3, 4, 6, 7].map((n) => lowestBracket(n))).toEqual([1, 3, 3, 4, 4, 5]);
  expect([0, 1, 3, 4].map((n) => lowestBracket(0, n))).toEqual([1, 4, 4, 5]);
  expect(lowestBracket(0, 0, 1)).toBe(4);
});

test('the chosen bracket is raised to the floor, never lowered, and nothing forced means the choice stands', () => {
  const cards = [card('Rhystic Study'), card('Mana Vault', { zone: 'side' })];
  expect(bracketOf({ cards, chosen: 2, isGameChanger: changer, combos: 0 })).toMatchObject({ lowest: 3, counts: 3, picked: 2 });
  expect(bracketOf({ cards, chosen: 5, isGameChanger: changer, combos: 0 }).counts).toBe(5);
  expect(bracketOf({ cards: [card('Forest')], chosen: 2, isGameChanger: changer, combos: 0 })).toMatchObject({ lowest: null, counts: 2 });
  expect(bracketOf({ cards: [card('Forest')], chosen: null, isGameChanger: changer, combos: 0 }).counts).toBeNull();
  const fast = bracketOf({ cards: [card('Mana Vault', { count: 1 }), card('Ancient Tomb')], chosen: null, isGameChanger: changer, combos: 0 });
  expect(fast).toMatchObject({ counts: 4, fastMana: { total: 2 } });
  const words = bracketAnswer('D', bracketOf({ cards, chosen: 1, isGameChanger: changer, combos: 0 }), { combosChecked: false });
  expect(words).toContain('D: Bracket 3 (Clash).');
  expect(words).toContain('below that');
  expect(words).toContain('were not checked');
});

test('the Game Changers list is read once a week, halves count, and an older copy is kept if Scryfall fails', async () => {
  let time = 0;
  let asked = 0;
  let up = true;
  const list = createGameChangers({ now: () => time, client: { get: async () => { asked += 1; if (!up) throw new Error('down'); return { data: [{ name: 'Front Half // Back Half' }], has_more: false }; } } });
  const is = await list.check();
  expect(is('front half')).toBe(true);
  expect(is('Back Half')).toBe(true);
  expect(is('Forest')).toBe(false);
  await list.check();
  expect(asked).toBe(1);
  time = 8 * 24 * 60 * 60 * 1000;
  up = false;
  expect((await list.check())('Front Half')).toBe(true);
  expect(asked).toBe(2);
  await expect(createGameChangers({ client: { get: async () => ({ data: [] }) } }).check()).rejects.toThrow();
});

test('the fast mana cards and bracket names are still the same as the app\'s', () => {
  const app = readFileSync(new URL('../../../src/lib/deckBrackets.ts', import.meta.url), 'utf8');
  const block = app.slice(app.indexOf('const FAST_MANA'), app.indexOf(']);', app.indexOf('const FAST_MANA')));
  const names = [...block.matchAll(/'([^'\n]+)'|"([^"\n]+)"/g)].map((m) => m[1] ?? m[2]);
  expect([...FAST_MANA].sort()).toEqual(names.sort());
  for (const [n, name] of Object.entries(BRACKET_NAMES)) expect(app).toContain(`n: ${n}, name: '${name}'`);
});
