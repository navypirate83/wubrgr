/* =====================================================================
   TESTS: THE LOCAL COMBO CHECK (utils/localCombos.js)
   Matching by name (capitals, accents, quotes, either half of a two-faced
   card), "must be the commander", most popular first and capped, a list that
   isn't there yet, and a failed download keeping the old list.
   ===================================================================== */

import { jest } from '@jest/globals';
import { LocalComboError, createLocalCombos, nameKeys, plainName } from '../../utils/localCombos.js';

const c = (id, cards, extra = {}) => ({ id, cards, produces: ['Infinite things'], popularity: 1, ...extra });
const listOf = (combos) => ({ source: 'Commander Spellbook', link: 'https://commanderspellbook.com/', madeAt: '2026-12-17T00:00:00.000Z', sourceTimestamp: 't', sourceVersion: 'v', count: combos.length, combos });
const withList = (combos) => { const local = createLocalCombos(); local.use(listOf(combos)); return local; };

test('names are compared without capitals, accents or curly quotes, and halves of two-faced cards count', () => {
  expect(plainName('  Lim-Dûl’s  Vault ')).toBe("lim-dul's vault");
  expect(nameKeys('Bilbo, Luckwearer // Burglar\'s Plot')).toEqual(["bilbo, luckwearer // burglar's plot", 'bilbo, luckwearer', "burglar's plot"]);
  expect(nameKeys('Sol Ring')).toEqual(['sol ring']);
});

test('a combo is found only when both cards are in the deck', async () => {
  const local = withList([c('a', ['Dramatic Reversal', 'Isochron Scepter']), c('b', ['Sol Ring', 'Mana Vault'])]);
  const both = await local.twoCardCombos([], ['Dramatic Reversal', 'Isochron Scepter', 'Forest']);
  expect(both.combos.map((x) => x.id)).toEqual(['a']);
  expect(both.stale).toBe(false);
  expect(both.madeAt).toBe('2026-12-17T00:00:00.000Z');
  expect((await local.twoCardCombos([], ['Dramatic Reversal', 'Forest'])).combos).toEqual([]);
  // Capitals and accents don't matter
  expect((await local.twoCardCombos([], ['dramatic REVERSAL', 'isochron scepter'])).combos).toHaveLength(1);
});

test('a two-faced or adventure card matches by its whole name or by either half', async () => {
  const local = withList([c('a', ['Kobayashi Maru Scenario', "Bilbo, Luckwearer // Burglar's Plot"])]);
  for (const written of ["Bilbo, Luckwearer // Burglar's Plot", 'Bilbo, Luckwearer', "Burglar's Plot"]) {
    expect((await local.twoCardCombos([], ['Kobayashi Maru Scenario', written])).combos).toHaveLength(1);
  }
  // And the other way round: the combo names only one half, the deck has the whole name
  const half = withList([c('b', ['Alpha Card', 'Front Half'])]);
  expect((await half.twoCardCombos([], ['Alpha Card', 'Front Half // Back Half'])).combos).toHaveLength(1);
});

test('a combo that needs a card as the commander counts only when it is', async () => {
  const local = withList([c('a', ['Emrakul, the Exigent Doom', 'Sanctum of Eternity'], { commander: ['Emrakul, the Exigent Doom'] })]);
  const deck = ['Emrakul, the Exigent Doom', 'Sanctum of Eternity'];
  expect((await local.twoCardCombos([], deck)).combos).toEqual([]);
  expect((await local.twoCardCombos(['Sanctum of Eternity'], deck)).combos).toEqual([]);
  expect((await local.twoCardCombos(['Emrakul, the Exigent Doom'], deck)).combos).toHaveLength(1);
});

test('the most popular come first and no more than 25 are given', async () => {
  const combos = Array.from({ length: 40 }, (_, i) => c(`c${String(i).padStart(2, '0')}`, ['Hub', `Spoke ${i}`], { popularity: i }));
  const local = withList(combos);
  const found = (await local.twoCardCombos([], ['Hub', ...combos.map((x) => x.cards[1])])).combos;
  expect(found).toHaveLength(25);
  expect(found[0].id).toBe('c39');
  expect(found[24].id).toBe('c15');
});

test('with no list loaded yet it says so, and a failed download keeps the list it had', async () => {
  const empty = createLocalCombos({ fetchFn: async () => ({ ok: false, status: 503 }) });
  expect(empty.ready()).toBe(false);
  expect(empty.info()).toBeNull();
  await expect(empty.twoCardCombos([], ['A'])).rejects.toBeInstanceOf(LocalComboError);
  expect(await empty.load()).toBe(false);
  expect(empty.problem).toContain('503');

  const many = Array.from({ length: 1100 }, (_, i) => c(`c${i}`, ['A', `B${i}`]));
  let answer = { ok: true, status: 200, json: async () => listOf(many) };
  const local = createLocalCombos({ fetchFn: async () => answer });
  expect(await local.load()).toBe(true);
  expect(local.info()).toMatchObject({ count: 1100, madeAt: '2026-12-17T00:00:00.000Z' });
  // Tomorrow the download breaks, or sends a list that is too small: yesterday's stays
  answer = { ok: false, status: 500 };
  expect(await local.load()).toBe(false);
  answer = { ok: true, status: 200, json: async () => listOf(many.slice(0, 3)) };
  expect(await local.load()).toBe(false);
  expect(local.info().count).toBe(1100);
  expect((await local.twoCardCombos([], ['A', 'B7'])).combos).toHaveLength(1);
});

test('while there is no list it tries again in 10 minutes; once it has one it waits 6 hours', async () => {
  jest.useFakeTimers();
  try {
    const many = Array.from({ length: 1100 }, (_, i) => c(`c${i}`, ['A', `B${i}`]));
    let up = false;
    let asked = 0;
    const local = createLocalCombos({ fetchFn: async () => { asked += 1; return up ? { ok: true, status: 200, json: async () => listOf(many) } : { ok: false, status: 404 }; } });
    local.start();
    await jest.advanceTimersByTimeAsync(0);
    expect(asked).toBe(1);
    expect(local.ready()).toBe(false);
    // Published a little later: the next try (10 minutes on) picks it up
    up = true;
    await jest.advanceTimersByTimeAsync(10 * 60 * 1000 + 10);
    expect(asked).toBe(2);
    expect(local.ready()).toBe(true);
    // Now it waits 6 hours, not 10 minutes
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(asked).toBe(2);
    await jest.advanceTimersByTimeAsync(5 * 60 * 60 * 1000 + 10 * 60 * 1000);
    expect(asked).toBe(3);
    local.stop();
  } finally {
    jest.useRealTimers();
  }
});
