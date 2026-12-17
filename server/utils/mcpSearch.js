/* =====================================================================
   SEARCHING ONE PERSON'S CARDS (for the chat door's search_collection tool)
   Takes every card an account has in its binders, lists and decks, keeps the
   ones that fit what was asked (name, color, type, set, rarity, where), and
   writes them out as short lines that say WHERE each copy is. A binder, a list
   and a deck are kept apart on purpose: a card in a list (often a wish list) or
   a deck is not counted as one the person owns in a binder.
   Nothing private leaves: no price paid, no dates, no notes, no pictures.
   Card color, type and rarity come from the details the app saves with a card;
   a card that has none can't be matched by those, and the answer says how many
   were left out.
   Plain JavaScript with no database, so it can be tested alone.
   ===================================================================== */

import { plainName } from './localCombos.js';

// The most different cards one answer holds
export const MAX_RESULTS = 50;

const COLOR_WORDS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G', colorless: 'C', w: 'W', u: 'U', b: 'B', r: 'R', g: 'G', c: 'C' };

// "red", "WU", "white and blue", "colorless" -> a list of letters, or null if it makes no sense
export function colorsAsked(text) {
  const words = String(text ?? '').toLowerCase().split(/[^a-z]+/).filter((word) => word && word !== 'and');
  if (words.length === 0) return null;
  const letters = [];
  for (const word of words) {
    if (COLOR_WORDS[word]) letters.push(COLOR_WORDS[word]);
    else if (/^[wubrgc]+$/.test(word)) letters.push(...word.toUpperCase());
    else return null;
  }
  return [...new Set(letters)];
}

// The text of one card's detail: from the saved notes, or (lists and decks) the type line kept on the card
const typeOf = (card) => card.extra?.Type || card.typeLine || '';
const colorsOf = (card) => card.extra?.Colors ?? null;
const rarityOf = (card) => card.extra?.Rarity ?? null;

// Does this card fit? Returns 'yes', 'no', or 'unknown' (the detail needed to tell isn't saved)
export function fits(card, filters) {
  if (filters.name && !plainName(card.name).includes(plainName(filters.name))) return 'no';
  if (filters.set && String(card.set).toLowerCase() !== filters.set.trim().toLowerCase()) return 'no';
  if (filters.kind && card.kind !== filters.kind) return 'no';
  if (filters.where && !plainName(card.place).includes(plainName(filters.where))) return 'no';
  let unknown = false;
  if (filters.colors) {
    const saved = colorsOf(card);
    if (saved === null) unknown = true;
    else if (filters.colors.includes('C')) { if (saved !== 'C') return 'no'; }
    else if (!filters.colors.every((color) => saved.includes(color))) return 'no';
  }
  if (filters.type) {
    const type = typeOf(card);
    if (!type) unknown = true;
    else if (!type.toLowerCase().includes(filters.type.trim().toLowerCase())) return 'no';
  }
  if (filters.rarity) {
    const rarity = rarityOf(card);
    if (rarity === null) unknown = true;
    else if (rarity.toLowerCase() !== filters.rarity.trim().toLowerCase()) return 'no';
  }
  return unknown ? 'unknown' : 'yes';
}

// Where a copy is, in words: binder "Staples" / deck "Krenko" (sideboard)
function placeText(card) {
  const zone = card.zone === 'side' ? ' (sideboard)' : card.zone === 'maybe' ? ' (maybe board, not in the deck)' : card.zone === 'command' ? ' (commander)' : '';
  return `${card.kind} "${card.place}"${zone}`;
}

// The search: gives the answer as text. "cards" are rows with kind and place (see cardsWithPlace).
export function searchCollection(cards, filters) {
  // The same printing in several places is one line: group by name, set and number
  const found = new Map();
  let leftOut = 0;
  for (const card of cards) {
    const result = fits(card, filters);
    if (result === 'unknown') leftOut += 1;
    if (result !== 'yes') continue;
    const key = `${card.name}|${card.set}|${card.number}`;
    if (!found.has(key)) found.set(key, { card, places: new Map() });
    const where = placeText(card);
    const tally = found.get(key).places.get(where) ?? { count: 0, foil: 0 };
    tally.count += card.count;
    if (card.foil) tally.foil += card.count;
    found.get(key).places.set(where, tally);
  }
  const results = [...found.values()].sort((a, b) => a.card.name.localeCompare(b.card.name) || String(a.card.set).localeCompare(String(b.card.set)));
  const out = [];
  if (results.length === 0) out.push('No cards found for that.');
  else out.push(`${results.length} card${results.length === 1 ? '' : 's'} found${results.length > MAX_RESULTS ? `, showing the first ${MAX_RESULTS}. Narrow the search to see the rest` : ''}:`);
  for (const { card, places } of results.slice(0, MAX_RESULTS)) {
    const cost = card.extra?.['Mana cost'] && card.extra['Mana cost'] !== 'none' ? ` ${card.extra['Mana cost']}` : card.manaCost ? ` ${card.manaCost}` : '';
    const type = typeOf(card) ? ` - ${typeOf(card)}` : '';
    const printing = card.set ? ` (${String(card.set).toUpperCase()}${card.number ? ` #${card.number}` : ''})` : '';
    const where = [...places].map(([place, tally]) => `${tally.count} in ${place}${tally.foil > 0 ? ` (${tally.foil} foil)` : ''}`).join('; ');
    out.push(`- ${card.name}${cost}${type}${printing}: ${where}`);
  }
  if (leftOut > 0) out.push('', `(${leftOut} card${leftOut === 1 ? '' : 's'} could not be checked because no color, type or rarity is saved for ${leftOut === 1 ? 'it' : 'them'} yet. Opening it in the app fills that in.)`);
  return out.join('\n');
}
