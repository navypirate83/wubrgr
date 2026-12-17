/* =====================================================================
   WHAT THE CARDS ARE WORTH (for the chat door's collection_value tool)
   Adds up each card's price for the store and price the person picked in
   Settings, times how many copies there are, using the same daily price files
   the app uses. A card that has no price (no file for its set, or no price for
   that printing and finish) is not guessed: it is counted as "without a price".
   The list of prices in a file and the store choices are the SAME as the app's
   (src/lib/prices.ts); a test checks they haven't drifted apart.
   Plain JavaScript with no database, so it can be tested alone.
   ===================================================================== */

// (zod describes what a tool may be asked)
import { z } from 'zod';

// The nine prices in the order the price files write them (never reorder)
export const PRICE_SLOTS = [
  'tcgplayer.market', 'tcgplayer.mid', 'tcgplayer.low', 'cardkingdom.retail', 'cardkingdom.buy',
  'cardmarket.trend', 'cardmarket.low', 'cardmarket.avg30', 'tcgplayer.high',
];
// Each store's money, and the prices a person can pick (the first is the start)
export const STORES = {
  tcgplayer: { name: 'TCGplayer', currency: 'USD', kinds: { market: 'Market', mid: 'Mid', low: 'Low' }, setting: 'tcgplayerPrice' },
  cardkingdom: { name: 'Card Kingdom', currency: 'USD', kinds: { retail: 'Retail', buy: 'Buy' }, setting: 'cardkingdomPrice' },
  cardmarket: { name: 'Cardmarket', currency: 'EUR', kinds: { trend: 'Trend', low: 'Low', avg30: '30-day average' }, setting: 'cardmarketPrice' },
};
// The most single cards listed as "the priciest"
export const TOP_CARDS = 10;

// Which price to use, from the person's saved settings (anything odd becomes TCGplayer Market)
export function pickedPrice(settings) {
  const store = STORES[settings?.priceStore] ? settings.priceStore : 'tcgplayer';
  const { kinds, setting, name, currency } = STORES[store];
  const saved = settings?.[setting];
  const kind = Object.hasOwn(kinds, saved ?? '') ? saved : Object.keys(kinds)[0];
  return { slot: PRICE_SLOTS.indexOf(`${store}.${kind}`), label: `${name} ${kinds[kind]}`, currency };
}

// Every price a chat assistant may ask for, by store: what Settings offers, plus TCGplayer's High (it is in
// the price files, though Settings doesn't offer it)
const ASKABLE = {
  tcgplayer: { ...STORES.tcgplayer.kinds, high: 'High' },
  cardkingdom: STORES.cardkingdom.kinds,
  cardmarket: STORES.cardmarket.kinds,
};
export const STORE_NAMES = Object.keys(STORES);
export const PRICE_NAMES = [...new Set(Object.values(ASKABLE).flatMap((kinds) => Object.keys(kinds)))];

// The two optional parts every tool that gives prices takes
export const PRICE_ASK = {
  store: z.enum(STORE_NAMES).optional().describe("Price at this store instead of the person's own choice (cardmarket is in euros). Only when they name a store."),
  price: z.enum(PRICE_NAMES).optional().describe("Which price: tcgplayer market, mid, low or high; cardkingdom retail (what it sells for) or buy (what the store pays); cardmarket trend, low or avg30"),
};

// The price for ONE question: the store and price named in it, otherwise the person's own choice.
// (A store with no price named uses the person's saved price for that store.) Nothing is saved.
// Gives the same shape as pickedPrice, or { problem } when that store has no such price.
export function askedPrice(settings, { store, price } = {}) {
  const mine = pickedPrice({ ...settings, ...(store && { priceStore: store }) });
  if (!price) return mine;
  const name = store ?? (STORES[settings?.priceStore] ? settings.priceStore : 'tcgplayer');
  const kinds = ASKABLE[name];
  if (!Object.hasOwn(kinds, price)) return { problem: `${STORES[name].name} has no "${price}" price. It has: ${Object.keys(kinds).join(', ')}.` };
  return { slot: PRICE_SLOTS.indexOf(`${name}.${price}`), label: `${STORES[name].name} ${kinds[price]}`, currency: STORES[name].currency };
}

// The prices to try, in order, for the one asked: a card often has no price in one column but has one in another.
// TCGplayer and Card Kingdom Retail fall back to TCGplayer Market, Mid then Low; Cardmarket stays in euros.
// Card Kingdom's "buy" price has no stand-in (no price means they aren't buying it).
export function slotsFor(slot) {
  const at = (name) => PRICE_SLOTS.indexOf(name);
  if (slot === at('cardkingdom.buy')) return [slot];
  const others = PRICE_SLOTS[slot]?.startsWith('cardmarket.')
    ? ['cardmarket.trend', 'cardmarket.low', 'cardmarket.avg30']
    : ['tcgplayer.market', 'tcgplayer.mid', 'tcgplayer.low'];
  return [...new Set([slot, ...others.map(at)])];
}

// One copy's price at the first column that has one: { value, slot } or null
export function firstPrice(card, entries, slot) {
  for (const tried of slotsFor(slot)) {
    const value = copyPrice(card, entries, tried);
    if (value !== null) return { value, slot: tried };
  }
  return null;
}

// The sentence that owns up to stand-in prices ('' when there were none)
export function standInNote(standIns, price) {
  if (standIns === 0) return '';
  return `${standIns} card${standIns === 1 ? '' : 's'} had no ${price.label} price, so another price was used (another ${price.currency === 'EUR' ? 'Cardmarket' : 'TCGplayer'} price, or another paper printing of the card).`;
}

// The printing's Scryfall id, which its picture address ends with
const ID_IN_IMAGE = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|png)/i;
export function printingId(card) {
  return ID_IN_IMAGE.exec(String(card.image ?? ''))?.[1]?.toLowerCase() ?? null;
}

// How a copy is finished, the same rule as the app: not foil, foil, or etched (a foil noted "etched")
const finishOf = (card) => (card.foil ? (card.extra?.Foil === 'etched' ? 'etched' : 'foil') : 'nonfoil');

// One copy's price from a set's file, or null. An etched copy uses the etched prices, or the foil ones.
export function copyPrice(card, entries, slot) {
  const id = printingId(card);
  const entry = id ? entries?.[id] : null;
  if (!entry) return null;
  const finish = finishOf(card);
  const prices = finish === 'etched' ? entry.e ?? entry.f : finish === 'foil' ? entry.f : entry.n;
  const value = prices?.[slot];
  return typeof value === 'number' && value > 0 ? value : null;
}

// Money written like the app: "$5.50", "€3.00"
export function money(value, currency) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

// The price files of every set these cards come from: Map of set code -> that set's prices (or null)
async function priceBooks(cards, setEntries) {
  const codes = [...new Set(cards.map((card) => String(card.set ?? '').toLowerCase()).filter(Boolean))];
  const books = new Map();
  // A few at a time, so a collection of many sets doesn't ask for them all at once
  for (let at = 0; at < codes.length; at += 8) {
    const some = codes.slice(at, at + 8);
    const found = await Promise.all(some.map(setEntries));
    some.forEach((code, i) => books.set(code, found[i]));
  }
  return books;
}

// Gives a function that says what ONE copy of a card costs (or null when it has no price), for these cards.
// "paperCard(name)" is for DECKS: a card with no price on its own printing is priced from a paper printing.
// each.standIn(card) says whether the price came from somewhere other than what was asked.
const MOST_STAND_INS = 30;
export async function priceEach(cards, price, setEntries, paperCard = null) {
  const books = await priceBooks(cards, setEntries);
  const own = (card) => firstPrice(card, books.get(String(card.set ?? '').toLowerCase()), price.slot);
  const others = new Map(); // card name -> the price of another printing
  if (paperCard && slotsFor(price.slot).length > 1) {
    const names = [...new Set(cards.filter((card) => !own(card)).map((card) => card.name))].slice(0, MOST_STAND_INS);
    for (const name of names) {
      let print = null;
      try { print = await paperCard(name); } catch { print = null; }
      if (!print || print.noPaper) continue;
      const stand = { set: String(print.set ?? '').toLowerCase(), image: print.image_uris?.normal ?? print.card_faces?.[0]?.image_uris?.normal, foil: print.chatFinish === 'foil' };
      const found = firstPrice(stand, await setEntries(stand.set), price.slot);
      if (found) others.set(name, found.value);
    }
  }
  const each = (card) => own(card)?.value ?? others.get(card.name) ?? null;
  each.standIn = (card) => { const found = own(card); return found ? found.slot !== price.slot : others.has(card.name); };
  return each;
}

// Work out the worth. "cards" have a place (the binder's, list's or deck's name); "setEntries" gets a set's file.
export async function worthOf(cards, price, setEntries) {
  const books = await priceBooks(cards, setEntries);
  let total = 0;
  let copies = 0;
  let unpriced = 0;
  let standIns = 0;
  const places = new Map();
  const priced = [];
  for (const card of cards) {
    const found = firstPrice(card, books.get(String(card.set ?? '').toLowerCase()), price.slot);
    copies += card.count;
    if (found === null) { unpriced += card.count; continue; }
    const each = found.value;
    if (found.slot !== price.slot) standIns += card.count;
    total += each * card.count;
    places.set(card.place, (places.get(card.place) ?? 0) + each * card.count);
    priced.push({ name: card.name, set: card.set, number: card.number, foil: card.foil, count: card.count, place: card.place, each });
  }
  priced.sort((a, b) => b.each - a.each || a.name.localeCompare(b.name));
  return { total: Math.round(total * 100) / 100, copies, unpriced, standIns, places: [...places].sort((a, b) => b[1] - a[1]), top: priced.slice(0, TOP_CARDS) };
}

// The answer as text
export function worthText(worth, price, { kindWord, built, top = 5 }) {
  const made = built ? new Date(built).toISOString().slice(0, 10) : 'an unknown date';
  const lines = [`${money(worth.total, price.currency)} for ${worth.copies} card${worth.copies === 1 ? '' : 's'} in your ${kindWord} (${price.label} prices from ${made}).`];
  if (worth.places.length > 1) {
    lines.push('', 'By place:', ...worth.places.map(([place, value]) => `- ${place}: ${money(value, price.currency)}`));
  }
  const best = worth.top.slice(0, Math.min(top, TOP_CARDS));
  if (best.length > 0) {
    lines.push('', 'Priciest (one copy):', ...best.map((card) => `- ${card.name}${card.foil ? ' (foil)' : ''} (${String(card.set).toUpperCase()} #${card.number}): ${money(card.each, price.currency)}${card.count > 1 ? `, ${card.count} copies` : ''} in "${card.place}"`));
  }
  if (worth.standIns > 0) lines.push('', standInNote(worth.standIns, price));
  if (worth.unpriced > 0) lines.push('', `${worth.unpriced} card${worth.unpriced === 1 ? ' has' : 's have'} no price for that choice and ${worth.unpriced === 1 ? 'is' : 'are'} not in the total.`);
  return lines.join('\n');
}
