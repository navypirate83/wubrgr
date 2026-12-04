/* =====================================================================
   CHECKS FOR READING A DECKLIST (deckImport.ts)
   Run with:  node --test src/lib/deckImport.test.ts
   Mostly: a Maybe board survives being written out and read back in.
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { deckToText, parseDeckCsv, parseDeckData, parseDeckText } from './deckImport.ts';

const card = (name: string, zone?: 'side' | 'command' | 'maybe', count = 1) => ({ name, set: 'cmm', number: '1', count, zone, image: '', manaCost: '', typeLine: '' });

test('text: a Maybeboard heading is read as the maybe board, tokens are still skipped', () => {
  const read = parseDeckText('Deck\n1 Sol Ring\n\nMaybeboard\n2 Arcane Signet\n\nTokens\n1 Treasure');
  assert.deepEqual(read.lines.map((l) => [l.name, l.zone, l.count]), [['Sol Ring', 'main', 1], ['Arcane Signet', 'maybe', 2]]);
});

test('text: what deckToText writes (with a Maybeboard) reads back the same', () => {
  const deck = { cards: [card('Atraxa', 'command'), card('Sol Ring'), card('Swords', 'side'), card('Idea', 'maybe', 3)] };
  const read = parseDeckText(deckToText(deck as never));
  assert.deepEqual(read.lines.map((l) => [l.name, l.zone, l.count]),
    [['Atraxa', 'command', 1], ['Sol Ring', 'main', 1], ['Swords', 'side', 1], ['Idea', 'maybe', 3]]);
});

test('csv: a Zone column saying maybe keeps the card on the maybe board', () => {
  // The columns our own download writes (see deckCsv.ts), here written by hand
  const file = ['Name,Set code,Collector number,Quantity,Deck,Format,Zone', 'Sol Ring,CMM,400,1,Test,Commander,main', 'Idea,CMM,1,2,Test,Commander,maybe', 'Swords,CMM,2,1,Test,Commander,sideboard'].join('\n');
  const read = parseDeckCsv(file);
  assert.deepEqual(read.lines.map((l) => [l.name, l.zone, l.count]), [['Sol Ring', 'main', 1], ['Idea', 'maybe', 2], ['Swords', 'side', 1]]);
});

test('json: Moxfield maybeboard and Archidekt maybeboard category become the maybe board', () => {
  const moxfield = parseDeckData({
    name: 'M', boards: {
      mainboard: { cards: { a: { quantity: 1, card: { name: 'Sol Ring' } } } },
      maybeboard: { cards: { b: { quantity: 1, card: { name: 'Idea' } } } },
    },
  });
  assert.deepEqual(moxfield?.lines.map((l) => [l.name, l.zone]), [['Sol Ring', 'main'], ['Idea', 'maybe']]);
  const entry = (name: string, categories: string[]) => ({ quantity: 1, categories, card: { oracleCard: { name } } });
  const archidekt = parseDeckData({
    categories: [{ name: 'Maybeboard', includedInDeck: false }],
    cards: [entry('Sol Ring', ['Ramp']), entry('Idea', ['Maybeboard'])],
  });
  assert.deepEqual(archidekt?.lines.map((l) => [l.name, l.zone]), [['Sol Ring', 'main'], ['Idea', 'maybe']]);
});

test('csv: etched foil and a condition are kept on the line; near mint (the usual) is not written', () => {
  const file = ['Name,Foil,Condition,Quantity', 'Sol Ring,etched,lightly_played,1', 'Arcane Signet,foil,near_mint,1', 'Command Tower,normal,,1'].join('\n');
  const [etched, foil, plain] = parseDeckCsv(file).lines;
  assert.deepEqual([etched.foil, etched.etched, etched.condition], [true, true, 'lightly_played']);
  assert.deepEqual([foil.foil, foil.etched, foil.condition], [true, undefined, undefined]);
  assert.deepEqual([plain.foil, plain.etched, plain.condition], [undefined, undefined, undefined]);
});
