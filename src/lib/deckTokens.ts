/* =====================================================================
   THE TOKENS A DECK NEEDS
   Works out which tokens you'll want on the table for a deck: for each
   card, what it makes, and then one list of them for the Deck stats screen.
   How a card's tokens are found:
   1. Scryfall links a card to the token cards made for it. Those are used
      first, and they are the token from the SAME SET as the card that makes
      it (Scryfall links each printing to its own set's token).
   2. A card that says "create a Treasure token" but has no link gets the most
      recent printing of that token (for the plain tokens like Treasure, Food
      and Clue, the rules give each a fixed name).
   3. A card that says "create a 2/2 black Zombie creature token" with no link
      gets the most recent printing of a token like that (name, size, colors).
   4. If no token card exists at all, it goes on a list of its own
      ("No token card exists for these").
   COPIES: a card that makes a copy of a permanent (Scute Swarm, Garth
   One-Eye) is shown on one "Copy" token, with what it copies written beside
   it. Cards that copy spells aren't listed, only copies of permanents.
   Only the lookups themselves (asking Scryfall) happen elsewhere (see
   hooks/useDeckTokens.ts); everything here is plain TypeScript with no
   React in it, so it can be tested on its own.
   ===================================================================== */

import type { ScryfallCard } from './scryfall';

/* ---------------------------------------------------------------------
   WHAT A CARD MAKES
   --------------------------------------------------------------------- */

// One thing a card makes, and how to find the token card for it
export type TokenAsk =
  // A token card Scryfall links to this printing (its id is in "id")
  | { kind: 'linked'; id: string; name: string }
  // A plain token the rules name (Treasure, Food...): the newest printing of that name
  | { kind: 'named'; name: string }
  // A token described in the card's text ("2/2 black Zombie"): the newest one that fits.
  // "label" is how it's written, "search" is the Scryfall search that finds it.
  | { kind: 'made'; label: string; search: string }
  // A copy of a permanent: "what" says which ("itself", "a token you control"); "linkedId" is
  // the Copy token card Scryfall links to this printing (if it does); "named" lists the cards a
  // card like Garth One-Eye may copy by name
  | { kind: 'copy'; what: string; linkedId?: string; named?: string[] };

// The tokens the rules give a fixed name to (rule 111.10)
const PLAIN_TOKENS = ['Treasure', 'Food', 'Gold', 'Walker', 'Shard', 'Clue', 'Blood', 'Powerstone', 'Incubator', 'Map', 'Junk', 'Lander', 'Mutagen', 'Vibranium', 'Heartwood'];

// The color words a card's text uses, and the letter for each
const COLOR_WORDS: Record<string, string> = { white: 'w', blue: 'u', black: 'b', red: 'r', green: 'g', colorless: 'c' };
// Words in "a 1/1 white Soldier creature token" that aren't part of the token's name
const NOT_A_NAME = new Set(['and', 'legendary', 'snow', 'artifact', 'enchantment', 'creature', 'land', 'tapped', 'untapped', 'nonartifact']);

// A card's rules text (both sides of a two-sided card), with curly quotes made plain
export function rulesTextOf(print: ScryfallCard): string {
  const text = print.oracle_text ?? (print.card_faces ?? []).map((face) => face.oracle_text ?? '').join('\n');
  return text.replace(/[‘’]/g, "'");
}

// "this creature" -> "itself", "target token you control" -> "a token you control"
function whatCopied(phrase: string, cardName: string): string {
  let text = phrase.trim().replace(/\s+(instead|except|with|until|and|then|at|for)\b.*$/i, '');
  if (/^(this|~|it)\b/i.test(text) || text.toLowerCase().startsWith(cardName.toLowerCase())) return 'itself';
  text = text.replace(/^(up to \w+ )?another target /i, 'another ').replace(/^(up to \w+ )?target /i, 'a ');
  return text;
}

// What one card makes (nothing: an empty list)
export function asksFor(print: ScryfallCard): TokenAsk[] {
  const asks: TokenAsk[] = [];
  const linked = (print.all_parts ?? []).filter((part) => part.component === 'token');
  const copyToken = linked.find((part) => part.name === 'Copy');
  const others = linked.filter((part) => part !== copyToken);
  const text = rulesTextOf(print);
  // The sentences that make something (so "sacrifice a Treasure token" doesn't count)
  const makers = text.split(/[.\n]/).filter((sentence) => /\bcreate/i.test(sentence));

  // Copies of permanents: "create a token that's a copy of this creature"
  const copy = text.match(/tokens? (?:that(?:'s| is| are)|which (?:is|are)) (?:a )?cop(?:y|ies) of ([^.;,]+)/i);
  if (copy) asks.push({ kind: 'copy', what: whatCopied(copy[1], print.name), linkedId: copyToken?.id });
  // ...and a card like Garth One-Eye: "create a copy of the card with the chosen name", from a named list
  if (/create (?:a|one) copy of the card (?:with|named)/i.test(text)) {
    const list = text.match(/(?:from )?among ([^.:]+?)(?:\.|:|$)/i)?.[1];
    const named = list ? list.split(/,\s*(?:and\s+)?|\s+and\s+/).map((name) => name.trim()).filter(Boolean) : [];
    asks.push({ kind: 'copy', what: named.length > 0 ? '' : 'a card', linkedId: copyToken?.id, named });
  }

  // The tokens Scryfall links to this card: the whole answer when it has any
  if (others.length > 0) {
    for (const part of others) asks.push({ kind: 'linked', id: part.id, name: part.name });
    return asks;
  }

  // No link: read what the card says
  for (const name of PLAIN_TOKENS) {
    if (makers.some((sentence) => new RegExp(`\\b${name} tokens?\\b`, 'i').test(sentence))) asks.push({ kind: 'named', name });
  }
  for (const sentence of makers) {
    const found = sentence.match(/(\d+|x)\/(\d+|x) ([^,]*?) tokens?\b/i);
    if (!found) continue;
    const words = found[3].replace(/,/g, ' ').split(/\s+/).filter(Boolean);
    const letters = words.map((word) => COLOR_WORDS[word.toLowerCase()]).filter(Boolean);
    const names = words.filter((word) => !COLOR_WORDS[word.toLowerCase()] && !NOT_A_NAME.has(word.toLowerCase()));
    if (names.length === 0) continue;
    const size = /x/i.test(found[1] + found[2]) ? '' : ` pow=${found[1]} tou=${found[2]}`;
    const colors = letters.length > 0 ? ` c=${[...letters].sort().join('')}` : '';
    const colorWords = words.filter((word) => COLOR_WORDS[word.toLowerCase()]).map((word) => word.toLowerCase());
    asks.push({
      kind: 'made',
      label: [`${found[1]}/${found[2]}`, colorWords.join(' and '), names.join(' ')].filter(Boolean).join(' '),
      search: `!"${names.join(' ')}"${size}${colors}`,
    });
  }
  return asks;
}

/* ---------------------------------------------------------------------
   THE LIST
   --------------------------------------------------------------------- */

// What the lookups found (see hooks/useDeckTokens.ts)
export type TokensFound = {
  // Token cards by their Scryfall id (the ones Scryfall links cards to)
  byId: Map<string, ScryfallCard>;
  // The newest token card for a plain name or a described token, by what was asked ("named:Treasure",
  // "made:!"Zombie" pow=2 tou=2 c=b"); null when no token card exists
  newest: Map<string, ScryfallCard | null>;
  // The cards a card like Garth One-Eye may copy, by lowercase name (to leave out instants and sorceries)
  cards: Map<string, ScryfallCard>;
};

// One token in the list
export type TokenRow = {
  // Steady identity, for lists
  key: string;
  name: string;
  // "1/1 red", "artifact", "emblem"
  summary: string;
  // The token's card (for its picture and set) and its set's name
  card: ScryfallCard;
  setName: string;
  // The cards that make it, by name
  makers: string[];
  // For the Copy token: one line per card, like "Scute Swarm copies itself"
  copyLines: string[];
};

// A token no card exists for
export type MissingRow = { key: string; summary: string; makers: string[] };

export type TokenList = { rows: TokenRow[]; missing: MissingRow[] };

// What a token card is, in a few words: "1/1 red", "artifact", "emblem"
export function summaryOf(token: ScryfallCard): string {
  const colors = (token.colors ?? token.card_faces?.[0]?.colors ?? []).map((c) => Object.keys(COLOR_WORDS).find((word) => COLOR_WORDS[word] === c.toLowerCase()) ?? c);
  const colorText = colors.length > 0 ? colors.join(' and ') : 'colorless';
  const size = token.power !== undefined && token.toughness !== undefined ? `${token.power}/${token.toughness}` : '';
  const type = (token.type_line ?? '').split('//')[0];
  if (/emblem/i.test(type)) return 'emblem';
  if (size) return `${size} ${colorText}`;
  const kind = type.replace(/^Token\s+/i, '').split('—')[0].trim().toLowerCase();
  return kind || 'token';
}

// Two tokens are "the same" when they have the same name, type, size, colors and text
function identityOf(token: ScryfallCard): string {
  return [token.name, token.type_line, token.power, token.toughness, (token.colors ?? []).join(''), token.oracle_text ?? ''].join('|');
}

// Build the list. "cards" is every card of the deck once (main deck and command zone), "mergeSame" puts a token
// that several cards make on one row (otherwise each set's version of it gets its own row).
export function buildTokenList(cards: { name: string; print: ScryfallCard }[], found: TokensFound, mergeSame: boolean): TokenList {
  const rows = new Map<string, TokenRow>();
  const missing = new Map<string, MissingRow>();

  // Put a card's token on its row (made if it's the first)
  function addTo(token: ScryfallCard, maker: string, copyLine?: string) {
    const key = mergeSame ? identityOf(token) : `${identityOf(token)}|${token.set}`;
    let row = rows.get(key);
    if (!row) {
      row = { key, name: token.name, summary: summaryOf(token), card: token, setName: token.set_name, makers: [], copyLines: [] };
      rows.set(key, row);
    }
    if (!row.makers.includes(maker)) row.makers.push(maker);
    if (copyLine && !row.copyLines.includes(copyLine)) row.copyLines.push(copyLine);
  }
  function addMissing(summary: string, maker: string) {
    const row = missing.get(summary) ?? { key: summary, summary, makers: [] };
    if (!row.makers.includes(maker)) row.makers.push(maker);
    missing.set(summary, row);
  }

  for (const { name, print } of cards) {
    for (const ask of asksFor(print)) {
      if (ask.kind === 'linked') {
        const token = found.byId.get(ask.id);
        if (token) addTo(token, name); else addMissing(ask.name, name);
      } else if (ask.kind === 'named') {
        const token = found.newest.get(`named:${ask.name}`);
        if (token) addTo(token, name); else addMissing(ask.name, name);
      } else if (ask.kind === 'made') {
        const token = found.newest.get(`made:${ask.search}`);
        if (token) addTo(token, name); else addMissing(ask.label, name);
      } else {
        // A copy. The cards a named copy may be of: only permanents are listed, so an instant or sorcery is left out
        let what = ask.what;
        if (ask.named && ask.named.length > 0) {
          const permanents = ask.named.filter((card) => !/\b(instant|sorcery)\b/i.test(found.cards.get(card.toLowerCase())?.type_line ?? ''));
          if (permanents.length === 0) continue;
          what = permanents.join(' or ');
        }
        const token = (ask.linkedId ? found.byId.get(ask.linkedId) : undefined) ?? found.newest.get('named:Copy');
        const line = `${name} copies ${what}`;
        if (token) addTo(token, name, line); else addMissing('Copy', name);
      }
    }
  }

  const byName = (a: { summary: string; name?: string }, b: { summary: string; name?: string }) => (a.name ?? a.summary).localeCompare(b.name ?? b.summary);
  return { rows: [...rows.values()].sort(byName), missing: [...missing.values()].sort(byName) };
}

// Every lookup the cards need: the token ids to fetch, the plain names and described tokens to search for,
// and the names of cards a Garth-like card may copy. (Cards already looked up are not asked about twice.)
export function lookupsFor(cards: { name: string; print: ScryfallCard }[]): { ids: string[]; searches: Map<string, string>; names: string[] } {
  const ids = new Set<string>();
  const searches = new Map<string, string>();
  const names = new Set<string>();
  for (const { print } of cards) {
    for (const ask of asksFor(print)) {
      if (ask.kind === 'linked') ids.add(ask.id);
      else if (ask.kind === 'named') searches.set(`named:${ask.name}`, `!"${ask.name}"`);
      else if (ask.kind === 'made') searches.set(`made:${ask.search}`, ask.search);
      else {
        if (ask.linkedId) ids.add(ask.linkedId); else searches.set('named:Copy', '!"Copy"');
        for (const name of ask.named ?? []) names.add(name);
      }
    }
  }
  return { ids: [...ids], searches, names: [...names] };
}
