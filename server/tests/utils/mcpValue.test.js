/* =====================================================================
   TESTS: PRICES FOR THE CHAT DOOR (utils/mcpValue.js and utils/priceFiles.js)
   The price choice, matching a card to its printing by its picture address,
   foil and etched, totals with copies, cards with no price, keeping files for
   an hour, and that the server's price order and choices are still the same as
   the app's.
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { PRICE_SLOTS, STORES, copyPrice, pickedPrice, printingId, worthOf, worthText } from '../../utils/mcpValue.js';
import { createPriceFiles } from '../../utils/priceFiles.js';

const ID = '00566375-e976-4e96-b751-cf0430452c9c';
const ID2 = '11566375-e976-4e96-b751-cf0430452c9c';
const image = (id) => `https://cards.scryfall.io/normal/front/0/0/${id}.jpg?123`;
const card = (name, extra = {}) => ({ name, set: 'cmm', number: '1', place: 'Box', image: image(ID), count: 1, foil: false, extra: {}, ...extra });
// Nine numbers in the file's order; market is the first
const file = { [ID]: { n: [1.5, 2, 1, 3, 1, 4, 3, 2, 9], f: [5, 6, 4, 7, 2, 8, 7, 6, 10], e: [20, 21, 19, 22, 9, 23, 22, 21, 30] }, [ID2]: { n: [0.25] } };

test('the price choice comes from the saved settings, and anything odd is TCGplayer Market', () => {
  expect(pickedPrice(undefined)).toEqual({ slot: 0, label: 'TCGplayer Market', currency: 'USD' });
  expect(pickedPrice({ priceStore: 'cardkingdom', cardkingdomPrice: 'buy' })).toEqual({ slot: 4, label: 'Card Kingdom Buy', currency: 'USD' });
  expect(pickedPrice({ priceStore: 'cardmarket' })).toEqual({ slot: 5, label: 'Cardmarket Trend', currency: 'EUR' });
  expect(pickedPrice({ priceStore: 'nonsense', tcgplayerPrice: 'high' }).slot).toBe(0);
});

test('a card is matched to its printing by its picture address, with its finish', () => {
  expect(printingId(card('A'))).toBe(ID);
  expect(printingId(card('A', { image: 'https://example.com/a.png' }))).toBeNull();
  expect(copyPrice(card('A'), file, 0)).toBe(1.5);
  expect(copyPrice(card('A', { foil: true }), file, 0)).toBe(5);
  expect(copyPrice(card('A', { foil: true, extra: { Foil: 'etched' } }), file, 0)).toBe(20);
  expect(copyPrice(card('A'), null, 0)).toBeNull();
  expect(copyPrice(card('A', { image: image(ID2), foil: true }), file, 0)).toBeNull();
});

test('totals count copies, list places and the priciest cards, and say what had no price', async () => {
  const cards = [card('Cheap', { count: 4, place: 'Box' }), card('Dear', { foil: true, place: 'Staples' }), card('Unknown', { set: 'zzz', count: 2 })];
  const worth = await worthOf(cards, pickedPrice({}), async (code) => (code === 'cmm' ? file : null));
  expect(worth).toMatchObject({ total: 11, copies: 7, unpriced: 2 });
  expect(worth.places).toEqual([['Box', 6], ['Staples', 5]]);
  expect(worth.top[0].name).toBe('Dear');
  const words = worthText(worth, pickedPrice({}), { kindWord: 'binders', built: '2026-12-17T06:00:00Z', top: 1 });
  expect(words).toContain('$11.00 for 7 cards in your binders (TCGplayer Market prices from 2026-12-17).');
  expect(words).toContain('- Dear (foil) (CMM #1): $5.00 in "Staples"');
  expect(words).not.toContain('Cheap (CMM');
  expect(words).toContain('2 cards have no price');
});

test('a set\'s file is asked for once an hour, a bad set code never becomes an address, and a failure is just no prices', async () => {
  let time = 0;
  const asked = [];
  const files = createPriceFiles({ base: 'https://x.test/prices/', now: () => time, fetchFn: async (url) => { asked.push(url); return { ok: true, json: async () => ({ a: 1 }) }; } });
  await files.set('CMM');
  await files.set('cmm');
  expect(asked).toEqual(['https://x.test/prices/set-cmm.json']);
  time = 61 * 60 * 1000;
  await files.set('cmm');
  expect(asked).toHaveLength(2);
  expect(await files.set('../etc')).toBeNull();
  expect(asked).toHaveLength(2);
  const broken = createPriceFiles({ fetchFn: async () => { throw new Error('down'); } });
  expect(await broken.set('cmm')).toBeNull();
  expect(await broken.built()).toBeNull();
});

test('the price order and choices are still the same as the app\'s', () => {
  const app = readFileSync(new URL('../../../src/lib/prices.ts', import.meta.url), 'utf8');
  const slots = [...app.slice(app.indexOf('PRICE_SLOTS = ['), app.indexOf('] as const', app.indexOf('PRICE_SLOTS = ['))).matchAll(/'([a-z]+\.[a-z0-9]+)'/g)].map((m) => m[1]);
  expect(PRICE_SLOTS).toEqual(slots);
  const kindsText = app.slice(app.indexOf('export const PRICE_KINDS'), app.indexOf('export const PRICE_SLOTS'));
  for (const [store, { kinds }] of Object.entries(STORES)) {
    const block = kindsText.slice(kindsText.indexOf(`${store}: [`), kindsText.indexOf('],', kindsText.indexOf(`${store}: [`)));
    expect([...block.matchAll(/id: '([a-z0-9]+)'/g)].map((m) => m[1])).toEqual(Object.keys(kinds));
  }
});
