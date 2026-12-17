/* =====================================================================
   TESTS: READING COMMANDER SPELLBOOK'S COMBO FILE (utils/comboFile.js)
   A small made-up file in the real file's shape: only the two-card combos
   that need nothing else survive, odd cases (braces inside names, a combo
   split between two pieces, a squeezed or unpacked file) read the same, and a
   list that looks wrong is never accepted.
   ===================================================================== */

import { gzipSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { isTwoCardCombo, looksRight, publishedList, readTwoCardCombos, slimCombo } from '../../utils/comboFile.js';

const use = (name, extra = {}) => ({ card: { name, oracleId: 'x', imageUriFrontPng: 'https://example.com/a.png' }, zoneLocations: ['B'], quantity: 1, mustBeCommander: false, ...extra });
const combo = (id, uses, extra = {}) => ({ id, status: 'OK', spoiler: false, uses, requires: [], produces: [{ feature: { id: 1, name: 'Infinite mana' }, quantity: 1 }], popularity: 5, ...extra });

// A file like theirs: stamps first, then the combos, then another kind of record that is not a combo
const FILE = JSON.stringify({
  timestamp: '2026-12-17T04:11:15+00:00',
  version: '7.6.10',
  variants: [
    combo('1-2', [use('Zebra {braces} Card'), use('Alpha, "Quoted" One')], { popularity: 9 }),
    combo('3-4-5', [use('A'), use('B'), use('C')]),
    combo('6-7', [use('Needs Template'), use('B2')], { requires: [{ template: { name: 'a thing' } }] }),
    combo('8-9', [use('Spoiled One'), use('Spoiled Two')], { spoiler: true }),
    combo('10-11', [use('Not Checked'), use('Draft')], { status: 'D' }),
    combo('12-13', [use('Commander Card', { mustBeCommander: true }), use('Other Card')]),
  ],
  templates: [{ id: 1, name: 'not a combo' }],
});

const asBytes = (text, size = 7) => Readable.from((function* pieces() { const buffer = Buffer.from(text); for (let i = 0; i < buffer.length; i += size) yield buffer.subarray(i, i + size); })());

test('only two-card combos that need nothing else are kept, with their details', async () => {
  const read = await readTwoCardCombos(asBytes(FILE));
  expect(read.sourceVersion).toBe('7.6.10');
  expect(read.sourceTimestamp).toBe('2026-12-17T04:11:15+00:00');
  expect(read.combos.map((c) => c.id)).toEqual(['1-2', '12-13']);
  // The cards are A to Z, braces and quotes in names are fine, and the commander requirement is kept
  expect(read.combos[0]).toEqual({ id: '1-2', cards: ['Alpha, "Quoted" One', 'Zebra {braces} Card'], produces: ['Infinite mana'], popularity: 9 });
  expect(read.combos[1].commander).toEqual(['Commander Card']);
  expect(read.total).toBe(6);
});

test('a squeezed file and an unpacked one read the same, in any size of pieces', async () => {
  const plain = await readTwoCardCombos(asBytes(FILE, 1000));
  const tiny = await readTwoCardCombos(asBytes(FILE, 1));
  const squeezed = await readTwoCardCombos(Readable.from([gzipSync(FILE)]));
  expect(tiny.combos).toEqual(plain.combos);
  expect(squeezed.combos).toEqual(plain.combos);
});

test('the rule for a counting combo, and the small version of one', () => {
  expect(isTwoCardCombo(combo('a', [use('A'), use('B')]))).toBe(true);
  expect(isTwoCardCombo(combo('a', [use('A')]))).toBe(false);
  expect(isTwoCardCombo(combo('a', [use('A'), use('B')], { spoiler: true }))).toBe(false);
  expect(isTwoCardCombo({})).toBe(false);
  // No picture addresses or other bulk in the small version
  expect(JSON.stringify(slimCombo(combo('a', [use('A'), use('B')])))).not.toContain('http');
});

test('a list that looks wrong is not accepted', () => {
  const many = Array.from({ length: 1200 }, (_, i) => ({ id: `c${i}`, cards: ['A', `B${i}`], produces: [], popularity: 1 }));
  expect(looksRight(publishedList({ combos: many, sourceTimestamp: 't', sourceVersion: 'v' }))).toBe(true);
  expect(looksRight(publishedList({ combos: many.slice(0, 10) }))).toBe(false);
  expect(looksRight({ combos: [...many, { id: 'x', cards: ['only one'] }] })).toBe(false);
  expect(looksRight(null)).toBe(false);
  expect(publishedList({ combos: many }).count).toBe(1200);
  expect(publishedList({ combos: many }).link).toBe('https://commanderspellbook.com/');
});
