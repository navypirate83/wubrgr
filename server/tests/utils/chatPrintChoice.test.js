/* =====================================================================
   TESTS: WHICH PRINTING THE CHAT DOOR USES, AND WHAT IT REFUSES
   (utils/chatPrintChoice.js, utils/chatCards.js, and the stand-in prices in
   utils/mcpValue.js). No database and no internet.
   ===================================================================== */

import { goodAsItIs, legalRefusal, pickPaperPrint } from '../../utils/chatPrintChoice.js';
import { createChatCards } from '../../utils/chatCards.js';
import { firstPrice, priceEach, askedPrice } from '../../utils/mcpValue.js';
import { colorRefusal, commanderColors, copyLimit, copyRefusal, deckProblems, sizeNote } from '../../utils/chatDeckChecks.js';

// A pretend printing
const print = (set, prices = {}, more = {}) => ({ id: set, name: 'Mox Diamond', set, games: ['paper'], prices, ...more });
const online = print('tpr', { usd: null }, { digital: true, games: ['mtgo'] });

test('online-only and keepsake printings are never picked', () => {
  expect(goodAsItIs(online)).toBe(false);
  const best = pickPaperPrint([online, print('wc99', { usd: '1.00' }), print('30a', { usd: '2.00' }), print('v10', { usd_foil: '50.00' }), print('sth', { usd: '900.00' })]);
  expect(best).toMatchObject({ card: { set: 'sth' }, finish: 'nonfoil' });
  expect(pickPaperPrint([online, print('v10', { usd_foil: '50.00' })])).toMatchObject({ finish: 'foil' });
  expect(pickPaperPrint([online])).toBeNull();
});

test('a lookup that lands on an online printing is swapped for a paper one, and a priced one is kept', async () => {
  const asked = [];
  const client = { get: async (path) => { asked.push(path); return { data: [print('sth', { usd: '900.00' })] }; } };
  const service = { cardByName: async () => ({ data: online }) };
  const lookup = createChatCards(service, client);
  expect((await lookup.byName('Mox Diamond')).set).toBe('sth');
  await lookup.byName('Mox Diamond');
  expect(asked).toHaveLength(1);

  const priced = createChatCards({ cardByName: async () => ({ data: print('sth', { usd: '900.00' }) }) }, client);
  await priced.byName('Mox Diamond');
  expect(asked).toHaveLength(1);
});

test('banned and not-legal cards are refused; restricted only means one copy in vintage', () => {
  const card = { legalities: { commander: 'banned', standard: 'not_legal', vintage: 'restricted', paupercommander: 'restricted' } };
  expect(legalRefusal(card, 'commander')).toBe('is banned in commander');
  expect(legalRefusal(card, 'standard')).toBe('is not legal in standard');
  expect(legalRefusal(card, 'vintage', 1, 0)).toBeNull();
  expect(legalRefusal(card, 'vintage', 1, 1)).toContain('restricted');
  expect(legalRefusal(card, 'paupercommander')).toBeNull();
  expect(legalRefusal(card, 'casual')).toBeNull();
  expect(legalRefusal({ noPaper: true }, 'commander')).toContain('never printed on paper');
});

// The nine price columns: tcgplayer market, mid, low, card kingdom retail, buy, cardmarket trend, low, avg30, tcgplayer high
const ID = '00000001-0000-0000-0000-000000000000';
const deckCard = { name: 'Mox Diamond', set: 'tst', image: `https://x/${ID}.jpg`, count: 1 };
const file = (row) => ({ [ID]: { n: row } });

test('a missing price falls back to TCGplayer Mid then Low; a buy price has no stand-in', () => {
  const row = [null, null, 7, null, null, 4, null, null, null];
  expect(firstPrice(deckCard, file(row), 0)).toEqual({ value: 7, slot: 2 });
  expect(firstPrice(deckCard, file(row), 3)).toEqual({ value: 7, slot: 2 });
  expect(firstPrice(deckCard, file(row), 4)).toBeNull();
  expect(firstPrice(deckCard, file(row), 6)).toEqual({ value: 4, slot: 5 });
});

test('a deck card whose own printing has no price at all is priced from a paper printing', async () => {
  const paper = { name: 'Mox Diamond', set: 'sth', image_uris: { normal: `https://x/${ID}.jpg` } };
  const each = await priceEach([deckCard], askedPrice({}, {}), async (code) => (code === 'sth' ? file([900]) : {}), async () => paper);
  expect(each(deckCard)).toBe(900);
  expect(each.standIn(deckCard)).toBe(true);
});

// Colors, copies and size, the way a new player would be told
const facts = new Map([
  ['krenko, mob boss', { color_identity: ['R'] }],
  ['counterspell', { color_identity: ['U'] }],
  ['sol ring', { color_identity: [] }],
  ['relentless rats', { color_identity: ['B'], oracle_text: 'A deck can have any number of cards named Relentless Rats.' }],
  ['nazgûl', { color_identity: ['B'], oracle_text: 'A deck can have up to nine cards named Nazgûl.' }],
]);
const leader = { name: 'Krenko, Mob Boss', zone: 'command', count: 1 };
const main = (name, count = 1) => ({ name, zone: null, count });

test('a card outside the commander\'s colors is refused in plain words; colorless cards fit', () => {
  const allowed = commanderColors('commander', [leader], facts);
  expect(colorRefusal(allowed, facts.get('counterspell'))).toContain('has blue in it, and Krenko, Mob Boss only allows red');
  expect(colorRefusal(allowed, facts.get('sol ring'))).toBeNull();
  expect(commanderColors('commander', [main('Sol Ring')], facts)).toBeNull();
  expect(commanderColors('modern', [leader], facts)).toBeNull();
});

test('copy limits follow the format, except basic lands and cards that say otherwise', () => {
  expect(copyRefusal('commander', 'Sol Ring', facts.get('sol ring'), 1, 1)).toContain('only one copy');
  expect(copyRefusal('modern', 'Sol Ring', facts.get('sol ring'), 4, 0)).toBeNull();
  expect(copyRefusal('modern', 'Sol Ring', facts.get('sol ring'), 5, 0)).toContain('only 4 copies');
  expect(copyRefusal('commander', 'Mountain', null, 40, 0)).toBeNull();
  expect(copyLimit('commander', 'Relentless Rats', facts.get('relentless rats'))).toBe(Infinity);
  expect(copyLimit('commander', 'Nazgûl', facts.get('nazgûl'))).toBe(9);
});

test('the deck size and the cards already breaking a rule are pointed out', () => {
  const cards = [leader, main('Counterspell'), main('Sol Ring', 2), { name: 'Counterspell', zone: 'maybe', count: 5 }];
  expect(sizeNote('commander', cards)).toContain('needs 96 more');
  expect(sizeNote('modern', cards)).toContain('at least 60');
  const wrong = deckProblems('commander', cards, facts);
  expect(wrong).toHaveLength(2);
  expect(wrong.join(' ')).toContain('Sol Ring: a commander deck may have only one copy');
});
