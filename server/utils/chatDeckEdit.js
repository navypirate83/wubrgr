/* =====================================================================
   CHANGING A DECK FROM THE CHAT DOOR: THE RULES, WITH NO DATABASE
   The chat door's edit tools (utils/mcpDeckEdit.js) work a deck's cards out
   here, as plain lists, and only then save them. Keeping this part free of
   the database means every rule can be tested alone:
   - A card TAKEN OUT of a deck is never thrown away: it moves to the deck's
     maybe board (the cards being thought about, which count for nothing).
   - Copies of the same printing in the same place are one entry with a
     count, exactly as the app keeps them (src/lib/deckStorage.ts).
   - "Do I own it" is worked out by counting the binders' copies of a card
     NAME (a list is a wish list, and a deck's copy is separate), and the
     printing is compared too, the way the app does (src/lib/deckOwnership.ts).
   - A deck can carry RULES FOR CHAT: which cards may be added (any card,
     only cards the person owns, or only cards in chosen binders) and a
     budget. The card rule is enforced here; the budget is only reported.
     Basic lands don't count against the card rule unless the person says
     they must come from the binders too.
   - A card made here is saved like one added in the app (the same notes
     in "extra"), so the app can't tell the difference.
   Plain JavaScript.
   ===================================================================== */

import { nameKeys, plainName } from './localCombos.js';

// The formats with a command zone (the same list as the app's src/lib/deckFormats.ts)
export const COMMAND_FORMATS = new Set(['commander', 'oathbreaker', 'duel', 'paupercommander', 'predh', 'tlr']);
// The picture shown for a card with no picture (the same one the app uses)
export const CARD_BACK = 'https://backs.scryfall.io/large/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg';
// The most different cards one request may name, and the most copies of one card
export const MAX_CARDS_PER_CALL = 60;
export const MAX_COPIES = 999;
// The most a budget may be
export const MAX_BUDGET = 1000000;

/* ---------------------------------------------------------------------
   THE DECK'S RULES FOR CHAT
   --------------------------------------------------------------------- */

// The basic lands, by name (the rules of the game fix these names)
const BASIC_LANDS = new Set(['plains', 'island', 'swamp', 'mountain', 'forest', 'wastes']
  .flatMap((name) => [name, `snow-covered ${name}`]));
export const isBasicLand = (name) => BASIC_LANDS.has(plainName(name));

// The rules as saved, with every part filled in: { pool, binders, budget, freeBasics }
// (freeBasics: basic lands may always be added. It is on unless it was switched off.)
export function readRules(saved) {
  const pool = saved?.pool === 'owned' || saved?.pool === 'binders' ? saved.pool : 'any';
  const binders = pool === 'binders' && Array.isArray(saved?.binders) ? saved.binders.filter((id) => typeof id === 'string') : [];
  const budget = typeof saved?.budget === 'number' && saved.budget > 0 ? saved.budget : null;
  return { pool: pool === 'binders' && binders.length === 0 ? 'any' : pool, binders, budget, freeBasics: saved?.freeBasics !== false };
}

// Check new rules. "input" may have pool, binders (ids), budget and freeBasics; anything left out stays as "now".
// "binderIds" is the set of this account's binder ids. Gives { value } or { error }.
export function checkRules(input, now, binderIds) {
  const next = { ...readRules(now) };
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { error: 'rules must be an object' };
  if (input.pool !== undefined) {
    if (!['any', 'owned', 'binders'].includes(input.pool)) return { error: 'pool must be "any", "owned" or "binders"' };
    next.pool = input.pool;
    if (input.pool !== 'binders') next.binders = [];
  }
  if (input.binders !== undefined) {
    if (!Array.isArray(input.binders) || input.binders.some((id) => typeof id !== 'string')) return { error: 'binders must be a list of binder ids' };
    const ids = [...new Set(input.binders)];
    if (ids.length > 50) return { error: 'At most 50 binders' };
    if (ids.some((id) => !binderIds.has(id))) return { error: 'One of those binders was not found' };
    next.binders = ids;
    if (ids.length > 0) next.pool = 'binders';
  }
  if (next.pool === 'binders' && next.binders.length === 0) return { error: 'Choose at least one binder, or use "owned" for every binder' };
  if (input.freeBasics !== undefined) {
    if (typeof input.freeBasics !== 'boolean') return { error: 'freeBasics must be true or false' };
    next.freeBasics = input.freeBasics;
  }
  if (input.budget !== undefined) {
    if (input.budget === null) next.budget = null;
    else if (typeof input.budget !== 'number' || !Number.isFinite(input.budget) || input.budget <= 0 || input.budget > MAX_BUDGET) return { error: `budget must be a number above 0 (at most ${MAX_BUDGET}), or null for none` };
    else next.budget = Math.round(input.budget * 100) / 100;
  }
  return { value: next };
}

/* ---------------------------------------------------------------------
   CARDS AS PLAIN LISTS
   --------------------------------------------------------------------- */

// What a database row has that a card itself doesn't
const ROW_ONLY = new Set(['id', 'owner', 'deck', 'position', 'createdAt', 'updatedAt']);

// A deck card without the database's own bookkeeping (as it is worked on here, and as it is kept in a change's copy)
export function plainCard(row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) if (!ROW_ONLY.has(key)) out[key] = value;
  return out;
}

// A card from a change's saved copy, ready to be written again (its date is text in the copy)
export function cardFromCopy(saved) {
  const card = plainCard(saved);
  card.added = card.added ? new Date(card.added) : null;
  return card;
}

// Where a card is kept: 'main' (no zone), 'side', 'command' or 'maybe'
export const zoneOf = (card) => card.zone ?? 'main';

// Is this card called that? (Capital letters and accents don't matter, and either half of a two-sided card will do.)
export function isNamed(card, wanted) {
  const asked = plainName(wanted);
  return nameKeys(card.name).includes(asked) || nameKeys(wanted).includes(plainName(card.name));
}

// The same printing: set, number, side, language and foil-or-not (the app's rule for decks)
export function samePrinting(a, b) {
  return a.set === b.set && a.number === b.number && (a.face ?? 0) === (b.face ?? 0)
    && (a.lang || 'en') === (b.lang || 'en') && Boolean(a.foil) === Boolean(b.foil);
}

// How many copies of a card (by name) are in these zones
export function copiesIn(cards, name, zones) {
  return cards.reduce((sum, card) => (zones.includes(zoneOf(card)) && isNamed(card, name) ? sum + card.count : sum), 0);
}

// Take up to "count" copies of a card (all of them when count is undefined) out of these zones, looking in the
// order the zones are given. Gives { cards: what is left, taken: the entries taken (each with its count) }.
export function takeCopies(cards, name, count, zones) {
  let left = count ?? Infinity;
  const taken = [];
  const next = [];
  // Look through the zones in the order asked, but keep the cards in their own order
  const order = [...cards.keys()].sort((a, b) => zones.indexOf(zoneOf(cards[a])) - zones.indexOf(zoneOf(cards[b])) || a - b);
  const takeFrom = new Map();
  for (const index of order) {
    const card = cards[index];
    if (left <= 0 || !zones.includes(zoneOf(card)) || !isNamed(card, name)) continue;
    const some = Math.min(card.count, left);
    takeFrom.set(index, some);
    left -= some;
  }
  cards.forEach((card, index) => {
    const some = takeFrom.get(index) ?? 0;
    if (some > 0) taken.push({ ...card, count: some });
    if (card.count - some > 0) next.push(some > 0 ? { ...card, count: card.count - some } : card);
  });
  return { cards: next, taken };
}

// Put a card (with its count) into the main deck, the sideboard or the maybe board: the same printing already
// there gets more copies, otherwise it goes on the end
export function putCopies(cards, card, zone) {
  const placed = { ...card, zone: zone === 'main' ? null : zone, slot: null };
  const at = cards.findIndex((one) => zoneOf(one) === zone && samePrinting(one, placed) && isNamed(one, placed.name));
  if (at < 0) return [...cards, placed];
  return cards.map((one, index) => (index === at ? { ...one, count: Math.min(MAX_COPIES, one.count + placed.count) } : one));
}

/* ---------------------------------------------------------------------
   WHAT THE PERSON OWNS
   --------------------------------------------------------------------- */

// The printing with its finish, as one key: "cmm/400" or "cmm/400/foil"
const printKey = (card) => `${card.set}/${card.number}`.toLowerCase() + (card.foil ? '/foil' : '');

// Everything in the binders, by card name: Map of plain name -> { copies, prints: [{ key, card, count }] }.
// "onlyBinders" (a list of binder ids) leaves every other binder out.
export function ownedIndex(binderCards, onlyBinders = null) {
  const wanted = onlyBinders ? new Set(onlyBinders) : null;
  const owned = new Map();
  for (const card of binderCards) {
    if (wanted && !wanted.has(card.binder)) continue;
    const name = plainName(card.name);
    const entry = owned.get(name) ?? { copies: 0, prints: [] };
    entry.copies += card.count;
    const key = printKey(card);
    const print = entry.prints.find((one) => one.key === key);
    if (print) print.count += card.count;
    else entry.prints.push({ key, card, count: card.count });
    owned.set(name, entry);
  }
  return owned;
}

// What the person owns of a card name (a two-sided card is found by its whole name or either half)
export function ownedOf(owned, name) {
  for (const key of nameKeys(name)) if (owned.has(key)) return owned.get(key);
  return null;
}

// One deck entry against the binders: 'no' (not owned at all), 'other' (owned, but not this printing) or 'yes'
export function ownMark(card, owned) {
  const have = ownedOf(owned, card.name);
  if (!have || have.copies === 0) return 'no';
  return have.prints.some((print) => print.key === printKey(card)) ? 'yes' : 'other';
}

// The cards a deck needs that the binders don't have enough of. The maybe board is not part of the deck, so it
// is left out. Gives { missing: [{ name, need, have, short, card }], otherPrinting: [names] }, in deck order.
export function missingCards(cards, owned) {
  const groups = new Map();
  for (const card of cards) {
    if (zoneOf(card) === 'maybe') continue;
    const key = plainName(card.name);
    const group = groups.get(key) ?? { name: card.name, need: 0, card, entries: [] };
    group.need += card.count;
    group.entries.push(card);
    groups.set(key, group);
  }
  const missing = [];
  const otherPrinting = [];
  for (const group of groups.values()) {
    const have = ownedOf(owned, group.name)?.copies ?? 0;
    if (have < group.need) missing.push({ name: group.name, need: group.need, have, short: group.need - have, card: group.card });
    else if (group.entries.every((card) => ownMark(card, owned) === 'other')) otherPrinting.push(group.name);
  }
  return { missing, otherPrinting };
}

// The cards already in a deck that its card rule would not allow: [{ name, need, have }]. The maybe board is
// left out, and so are basic lands when they are free. "pool" is what counts as owned for the rule.
export function ruleBreakers(cards, rules, pool) {
  const clean = readRules(rules);
  if (clean.pool === 'any') return [];
  return missingCards(cards, pool).missing
    .filter((one) => !(clean.freeBasics && isBasicLand(one.name)))
    .map(({ name, need, have }) => ({ name, need, have }));
}

// What changed between two sets of rules, in words ('' when nothing did). "money" writes an amount and
// "binderNames" maps a binder's id to its name.
export function ruleChangeWords(before, after, binderNames, money) {
  const was = readRules(before);
  const now = readRules(after);
  const from = (rules) => (rules.pool === 'any' ? 'any card'
    : rules.pool === 'owned' ? 'cards I own'
      : rules.binders.map((id) => binderNames.get(id) ?? 'a deleted binder').join(' + '));
  const budget = (rules) => (rules.budget === null ? 'none' : money(rules.budget));
  const parts = [];
  if (from(was) !== from(now)) parts.push(`cards from ${from(was)} to ${from(now)}`);
  if (was.freeBasics !== now.freeBasics) parts.push(now.freeBasics ? 'basic lands no longer count' : 'basic lands now count');
  if (was.budget !== now.budget) parts.push(`budget from ${budget(was)} to ${budget(now)}`);
  return parts.length === 0 ? '' : `Changed the rules: ${parts.join('; ')}`;
}

/* ---------------------------------------------------------------------
   MAKING A DECK CARD FROM A LOOKED-UP CARD
   (the same notes the app saves: src/lib/cardDetails.ts and deckZones.ts)
   --------------------------------------------------------------------- */

const symbolsOf = (cost) => [...String(cost ?? '').matchAll(/\{([^}]+)\}/g)].map((found) => found[1]);
const inColorOrder = (letters) => [...letters].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
const costOf = (print) => print.mana_cost || print.card_faces?.[0]?.mana_cost;

function colorsOf(print) {
  let found = print.colors ?? print.card_faces?.[0]?.colors;
  if (!found) {
    const letters = new Set();
    for (const symbol of symbolsOf(costOf(print))) for (const letter of symbol.split('/')) if (letter.length === 1 && 'WUBRG'.includes(letter)) letters.add(letter);
    found = [...letters];
  }
  return inColorOrder(found);
}

function manaValueOf(print) {
  if (typeof print.cmc === 'number') return print.cmc;
  let total = 0;
  for (const symbol of symbolsOf(costOf(print))) {
    if (/^\d+$/.test(symbol)) total += Number(symbol);
    else if (/^[XYZ]$/.test(symbol)) total += 0;
    else if (symbol.startsWith('2/')) total += 2;
    else total += 1;
  }
  return total;
}

const typeLineOf = (print) => String(print.type_line ?? print.card_faces?.[0]?.type_line ?? '').split('//')[0].trim();

// The notes about the CARD (the same for every printing of it)
function cardNotes(print) {
  const notes = { Colors: colorsOf(print).join('') || 'C' };
  const type = typeLineOf(print);
  if (type) notes.Type = type.slice(0, 190);
  notes['Mana value'] = String(manaValueOf(print));
  notes['Mana cost'] = costOf(print) || 'none';
  return notes;
}

// The notes about this PRINTING (its set, rarity, release date, and the other name printed on it)
function printNotes(print) {
  const notes = {};
  if (print.set_name) notes['Set name'] = String(print.set_name).slice(0, 100);
  const printed = print.flavor_name || print.card_faces?.[0]?.flavor_name;
  if (printed) notes['Printed name'] = String(printed).slice(0, 200);
  if (print.rarity) notes.Rarity = print.rarity;
  if (print.released_at) notes.Released = print.released_at;
  return notes;
}

// The color identity as a deck card saves it: letters in W U B R G order, "C" for none, "" when it isn't known
export function identityNote(print) {
  if (!Array.isArray(print.color_identity)) return '';
  return inColorOrder(print.color_identity).join('') || 'C';
}

// The picture of a printing's front (the card back when it has none)
function pictureOf(print) {
  if (print.image_status === 'missing' || print.image_status === 'placeholder') return CARD_BACK;
  const uris = print.image_uris ?? print.card_faces?.[0]?.image_uris;
  const found = uris?.normal ?? uris?.large;
  return typeof found === 'string' && found.startsWith('https://') ? found : CARD_BACK;
}

// The casting cost and type line shown under a deck card's name (a two-sided card: its front)
function costAndType(print) {
  const twoSided = !print.image_uris && (print.card_faces?.length ?? 0) > 1 && Boolean(print.card_faces[1].image_uris);
  const side = twoSided ? print.card_faces[0] : undefined;
  return { manaCost: String(side?.mana_cost ?? print.mana_cost ?? '').slice(0, 100), typeLine: String(side?.type_line ?? print.type_line ?? '').slice(0, 200) };
}

// A deck card from the printing Scryfall gives for a name
export function cardFromPrint(print, count = 1, now = new Date()) {
  const identity = identityNote(print);
  return {
    ...costAndType(print),
    zone: null,
    slot: null,
    name: print.name,
    set: String(print.set ?? '').toLowerCase(),
    number: String(print.collector_number ?? ''),
    face: 0,
    image: pictureOf(print),
    lang: 'en',
    count,
    // Foil only when that is the only finish this printing has a price for (utils/chatPrintChoice.js)
    foil: print.chatFinish === 'foil' || print.chatFinish === 'etched',
    added: now,
    extra: { ...printNotes(print), ...cardNotes(print), ...(identity ? { 'Color identity': identity } : {}), ...(print.chatFinish === 'etched' ? { Foil: 'etched' } : {}) },
  };
}

// The most notes a card may carry (the server's own check: utils/validate.js)
const MAX_NOTES = 20;

// A deck card that is the printing the person OWNS (a row from one of their binders). The binder card's own
// notes are kept (its condition and so on); the notes about the card itself come from the looked-up card.
export function cardFromBinder(binderCard, print, count = 1, now = new Date()) {
  const identity = identityNote(print);
  const first = { ...cardNotes(print), ...(identity ? { 'Color identity': identity } : {}) };
  const extra = { ...first };
  for (const [key, value] of Object.entries(binderCard.extra ?? {})) {
    if (key in extra || Object.keys(extra).length < MAX_NOTES) extra[key] = value;
  }
  return {
    ...costAndType(print),
    zone: null,
    slot: null,
    name: binderCard.name,
    set: binderCard.set,
    number: binderCard.number,
    face: binderCard.face ?? 0,
    image: binderCard.image,
    lang: binderCard.lang || 'en',
    count,
    foil: Boolean(binderCard.foil),
    added: now,
    extra,
  };
}

// What a commander can pair with, read from its looked-up card (the app's src/lib/deckZones.ts, "pairingsOf")
export function pairingsOf(print) {
  const text = print.oracle_text ?? (print.card_faces ?? []).map((face) => face.oracle_text ?? '').join('\n');
  const type = print.type_line ?? print.card_faces?.[0]?.type_line ?? '';
  const keywords = (print.keywords ?? []).map((word) => String(word).toLowerCase());
  const found = [];
  const named = /Partner with ([^(\n]+?)(?:\s*\(|\n|$)/.exec(text);
  const variant = /Partner\s?—\s?([^(\n]+?)(?:\s*\(|\n|$)/.exec(text);
  if (named) found.push({ kind: 'partner-with', value: named[1].trim() });
  else if (variant) found.push({ kind: 'variant', value: variant[1].trim() });
  else if (keywords.includes('partner')) found.push({ kind: 'partner' });
  if (keywords.includes('friends forever')) found.push({ kind: 'friends' });
  if (keywords.includes('choose a background')) found.push({ kind: 'background' });
  if (keywords.includes("doctor's companion")) found.push({ kind: 'companion' });
  if (/Time Lord Doctor/i.test(type)) found.push({ kind: 'doctor' });
  return found;
}

// A card as it sits in a command zone spot: one copy, with what its abilities allow saved with it
export function asCommander(card, print, slot) {
  const identity = identityNote(print);
  const pairing = JSON.stringify(pairingsOf(print));
  const extra = { ...card.extra, Pairing: pairing.length <= 100 ? pairing : '[]' };
  if (identity) extra['Color identity'] = identity;
  return { ...card, count: 1, zone: 'command', slot, extra };
}

/* ---------------------------------------------------------------------
   PICKING THE PRINTING FOR A CARD BEING ADDED, AND THE CARD RULE
   --------------------------------------------------------------------- */

// May "adding" more copies of this card go into the deck, by the deck's rule about which cards may be added?
// "pool" is what counts as owned for the rule (see ownedIndex), "inDeck" how many copies the deck's own zones
// already hold, and "forMaybe" true when the copies are only going to the maybe board (one owned copy is enough).
// Gives null when it may, or the reason it may not.
export function poolRefusal(rules, pool, name, adding, inDeck, forMaybe) {
  if (rules.pool === 'any') return null;
  if (rules.freeBasics !== false && isBasicLand(name)) return null;
  const where = rules.pool === 'owned' ? 'your binders' : rules.binders.length === 1 ? 'the chosen binder' : 'the chosen binders';
  const have = ownedOf(pool, name)?.copies ?? 0;
  if (have === 0) return `not in ${where} (this deck only takes cards from ${where})`;
  if (!forMaybe && inDeck + adding > have) return `only ${have} in ${where}, and the deck would need ${inDeck + adding}`;
  return null;
}

// The deck card to add for a looked-up card: the printing the person owns when that is clear (they own exactly
// one printing of it, or the deck only takes owned cards), otherwise the printing Scryfall gives for the name.
export function cardToAdd(print, count, rules, pool, everything, now = new Date()) {
  const fromPool = rules.pool === 'any' ? null : ownedOf(pool, print.name);
  if (fromPool?.prints.length) return cardFromBinder(fromPool.prints[0].card, print, count, now);
  const mine = ownedOf(everything, print.name);
  if (mine?.prints.length === 1) return cardFromBinder(mine.prints[0].card, print, count, now);
  return cardFromPrint(print, count, now);
}

/* ---------------------------------------------------------------------
   WORDS
   --------------------------------------------------------------------- */

// "1 card" or "3 cards"
export const cardsWord = (n) => `${n} card${n === 1 ? '' : 's'}`;
// "Sol Ring" or "2x Sol Ring"
export const countAndName = (card) => (card.count > 1 ? `${card.count}x ${card.name}` : card.name);
