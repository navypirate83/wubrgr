/* =====================================================================
   THE DECK-BUILDING RULES THE CHAT DOOR KEEPS, IN PLAIN WORDS
   Someone who doesn't know Magic well shouldn't end up with a deck they
   can't play, so the chat door checks:
   - COLORS: in Commander-style formats every card must fit the commander's
     colors (its "color identity").
   - COPIES: one of each card in Commander-style formats, four in the others
     (basic lands, and cards that say otherwise, are free of this).
   - SIZE: how many cards the deck still needs, or has too many.
   - cards ALREADY in the deck that break a rule are pointed out.
   Every reason is written so a new player understands it.
   Plain JavaScript with no database and no internet, so it can be tested alone.
   ===================================================================== */

import { plainName } from './localCombos.js';
import { isBasicLand } from './chatDeckEdit.js';
import { legalRefusal } from './chatPrintChoice.js';

// Each format: copies of one card, and its size ("exact" for Commander-style, "least" for the others)
const COMMANDER_STYLE = { commander: 100, duel: 100, paupercommander: 100, predh: 100, oathbreaker: 60, tlr: 50 };
const SIXTY_CARD = new Set(['standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'penny', 'premodern', 'oldschool', 'future']);
const NUMBER_WORDS = { seven: 7, nine: 9 };
const COLOR_WORDS = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

// The cards that are part of the deck (the maybe board is only a holding place)
const inDeck = (cards) => cards.filter((card) => card.zone !== 'maybe');
// A card's facts, by name ("facts" is a Map made by utils/chatCards.js)
const factOf = (facts, name) => facts.get(plainName(name)) ?? null;
const rulesText = (card) => card.oracle_text ?? (card.card_faces ?? []).map((face) => face.oracle_text ?? '').join('\n');

// "red and green", or "no colors"
export function colorWords(letters) {
  const words = Object.keys(COLOR_WORDS).filter((letter) => letters.includes(letter)).map((letter) => COLOR_WORDS[letter]);
  if (words.length === 0) return 'no colors';
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

export const isCommanderStyle = (format) => Object.hasOwn(COMMANDER_STYLE, format);

// The colors the deck is allowed, from its commander: { names, colors }, or null when there is no commander to go by.
// (In Oathbreaker only the Oathbreaker itself decides, not the signature spell.)
export function commanderColors(format, cards, facts) {
  if (!isCommanderStyle(format)) return null;
  const leaders = cards.filter((card) => card.zone === 'command' && (format !== 'oathbreaker' || (card.slot ?? 0) === 0));
  const known = leaders.map((card) => factOf(facts, card.name)).filter((fact) => Array.isArray(fact?.color_identity));
  if (leaders.length === 0 || known.length < leaders.length) return null;
  return { names: leaders.map((card) => card.name), colors: [...new Set(known.flatMap((fact) => fact.color_identity))] };
}

export function colorRefusal(allowed, fact) {
  if (!allowed || !Array.isArray(fact?.color_identity)) return null;
  const outside = fact.color_identity.filter((color) => !allowed.colors.includes(color));
  if (outside.length === 0) return null;
  return `has ${colorWords(outside)} in it, and ${allowed.names.join(' and ')} only allows ${colorWords(allowed.colors)} (a card's colors include any color symbol in its text)`;
}

// Which cards may sit in a command zone spot, as a Scryfall search: the SAME searches the app uses
// (src/lib/deckZones.ts, "slotQuery"). "first" is the card in spot 1 as the deck saves it.
// Gives null when nothing may go there yet.
const quoted = (name) => `"${String(name).replace(/"/g, '')}"`;
export function commanderQuery(format, slot, first) {
  const identity = first?.extra?.['Color identity'] ?? '';
  if (format === 'oathbreaker') {
    if (slot === 0) return 't:planeswalker';
    return first ? `(t:instant or t:sorcery) id<=${(identity === 'C' ? '' : identity).toLowerCase() || 'c'}` : null;
  }
  if (slot === 0) {
    if (format === 'paupercommander') return 't:creature in:uncommon';
    if (format === 'tlr') return '(is:commander or t:planeswalker) cmc<=3';
    return `is:commander legal:${format}`;
  }
  let pairings = [];
  try { pairings = JSON.parse(first?.extra?.Pairing ?? '[]'); } catch { pairings = []; }
  const choices = pairings.map((pairing) => {
    switch (pairing.kind) {
      case 'partner-with': return `!${quoted(pairing.value ?? '')}`;
      case 'variant': return `o:${quoted(`Partner—${pairing.value ?? ''}`)}`;
      case 'friends': return 'keyword:"friends forever"';
      case 'background': return 't:background';
      case 'companion': return 't:"time lord doctor"';
      case 'doctor': return `keyword:${quoted("doctor's companion")}`;
      default: return 'keyword:partner -o:"partner with" -o:"partner—"';
    }
  });
  if (choices.length === 0) return null;
  return choices.length === 1 ? choices[0] : `(${choices.map((choice) => `(${choice})`).join(' or ')})`;
}

// What that spot needs, in plain words
export function commanderNeeds(format, slot) {
  if (format === 'oathbreaker') return slot === 0 ? 'the Oathbreaker has to be a planeswalker' : "the signature spell has to be an instant or sorcery in the Oathbreaker's colors";
  if (slot === 1) return "it doesn't pair with the commander (the two cards' abilities have to match)";
  if (format === 'paupercommander') return 'a Pauper Commander has to be an uncommon creature';
  if (format === 'tlr') return 'a Tiny Leaders commander has to cost 3 or less and be a legendary creature, a planeswalker or a card that says it can be your commander';
  return 'a commander has to be a legendary creature, or a card that says it can be your commander';
}

// How many copies of this card a deck of this format may hold
export function copyLimit(format, name, fact) {
  if (isBasicLand(name) || !(isCommanderStyle(format) || SIXTY_CARD.has(format))) return Infinity;
  const said = rulesText(fact ?? {});
  if (/a deck can have any number of cards named/i.test(said)) return Infinity;
  const upTo = /a deck can have up to (\w+) cards named/i.exec(said)?.[1]?.toLowerCase();
  if (NUMBER_WORDS[upTo]) return NUMBER_WORDS[upTo];
  return isCommanderStyle(format) ? 1 : 4;
}

export function copyRefusal(format, name, fact, adding, already) {
  const limit = copyLimit(format, name, fact);
  if (already + adding <= limit) return null;
  return `a ${format} deck may have ${limit === 1 ? 'only one copy' : `only ${limit} copies`} of a card${already > 0 ? `, and it already has ${already}` : ''}`;
}

// "Needs 12 more cards" and so on; '' when the size is fine or the format has no size
export function sizeNote(format, cards) {
  const total = inDeck(cards).filter((card) => card.zone !== 'side').reduce((sum, card) => sum + card.count, 0);
  const exact = COMMANDER_STYLE[format];
  if (exact) {
    if (total < exact) return `A ${format} deck has exactly ${exact} cards, commander included: this one needs ${exact - total} more.`;
    if (total > exact) return `A ${format} deck has exactly ${exact} cards, commander included: this one has ${total - exact} too many.`;
    return '';
  }
  if (SIXTY_CARD.has(format) && total < 60) return `A ${format} deck needs at least 60 cards: this one needs ${60 - total} more.`;
  return '';
}

// Everything already in the deck that breaks a rule, one line each
export function deckProblems(format, cards, facts) {
  const allowed = commanderColors(format, cards, facts);
  const counted = new Map();
  for (const card of inDeck(cards)) {
    const key = plainName(card.name);
    counted.set(key, { name: card.name, count: (counted.get(key)?.count ?? 0) + card.count });
  }
  const lines = [];
  for (const [key, { name, count }] of counted) {
    const fact = facts.get(key);
    const why = (fact ? legalRefusal(fact, format, count, 0) : null)
      ?? colorRefusal(allowed, fact)
      ?? copyRefusal(format, name, fact, count, 0);
    if (why) lines.push(`- ${name}: ${why}`);
  }
  return lines;
}
