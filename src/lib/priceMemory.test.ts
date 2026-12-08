// Tests for the remembered prices (priceMemory.ts). Run with: node --test "src/**/*.test.ts"

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_REMEMBERED, exportPrices, fillPriceView, forgetPrices, newPriceView, rememberPrices,
  priceKeys, rememberedPrinting, restorePrices,
} from './priceMemory.ts';
import type { ScryfallCard } from './scryfall.ts';

// A pretend card (only the parts the memory looks at) and a pretend price file line
const card = (id: string) => ({ id }) as unknown as ScryfallCard;
const line = (price: number) => ({ n: [price] });

// Every test starts with nothing remembered
beforeEach(() => forgetPrices());

test('a screen gets the remembered prices', () => {
  rememberPrices([['aaa/1', card('x')]], new Map([['x', line(5)]]));
  const view = newPriceView();
  fillPriceView(view, ['aaa/1', 'aaa/2']);
  assert.equal(view.printings.size, 1);
  assert.deepEqual(view.book.get('x'), line(5));
});

test('an open screen keeps its prices; the next visit gets the newer ones', () => {
  rememberPrices([['aaa/1', card('x')]], new Map([['x', line(5)]]));
  const open = newPriceView();
  fillPriceView(open, ['aaa/1']);
  rememberPrices([['aaa/1', card('x')]], new Map([['x', line(9)]]));
  fillPriceView(open, ['aaa/1']);
  assert.deepEqual(open.book.get('x'), line(5));
  const next = newPriceView();
  fillPriceView(next, ['aaa/1']);
  assert.deepEqual(next.book.get('x'), line(9));
});

test('a price file that failed to download does not wipe the old price', () => {
  rememberPrices([['aaa/1', card('x')]], new Map([['x', line(5)]]));
  rememberPrices([['aaa/1', card('x')]], new Map());
  assert.deepEqual(rememberedPrinting('aaa/1')?.entry, line(5));
});

test('saving and reading back, without overwriting anything newer', () => {
  rememberPrices([['aaa/1', card('x')], ['aaa/2', card('y')]], new Map([['x', line(5)], ['y', line(6)]]));
  const saved = JSON.parse(JSON.stringify(exportPrices()));
  forgetPrices();
  rememberPrices([['aaa/1', card('x')]], new Map([['x', line(9)]]));
  restorePrices(saved);
  assert.deepEqual(rememberedPrinting('aaa/1')?.entry, line(9));
  assert.deepEqual(rememberedPrinting('aaa/2')?.entry, line(6));
});

test('a damaged save is ignored', () => {
  restorePrices('nonsense');
  restorePrices([null, ['aaa/1'], [2, {}]]);
  assert.equal(exportPrices().length, 0);
});

test('the memory has a limit, dropping the longest ago first', () => {
  rememberPrices(Array.from({ length: MAX_REMEMBERED + 1 }, (_, i) => [`s/${i}`, card(`id${i}`)] as [string, ScryfallCard]));
  assert.equal(exportPrices().length, MAX_REMEMBERED);
  assert.equal(rememberedPrinting('s/0'), undefined);
});

// Cards from The List have capitals in their numbers: the screen must still find what was filed in lowercase
test('a card number with capital letters is still found', () => {
  rememberPrices([['plst/csp-145', card('depths')]], new Map([['depths', line(3.82)]]));
  const view = newPriceView();
  fillPriceView(view, priceKeys('plst/CSP-145'));
  assert.equal(view.printings.get('plst/csp-145')?.id, 'depths');
  assert.deepEqual(priceKeys(''), []);
});
