/* =====================================================================
   "CARDS TO GET": THE SHOPPING LIST FOR A DECK
   From a deck and what is in your binders, work out which cards still have
   to be bought, what they cost, and the plain text to copy. It uses the
   same marks the deck's red borders use (see deckOwnership.ts):
     'card'     you own no copy of this card
     'printing' you own the card, but not this printing (counted only when
                the person asks for versions too)
   Cards on the maybe board are not part of the deck, so they are left out;
   the commander and the sideboard are counted. Basic lands can be left out.
   It only reads: nothing in the deck or the binders changes. Plain
   TypeScript with no React in it.
   ===================================================================== */

import type { DeckCard } from './deckStorage';
import type { Mark } from './deckOwnership';

// One line of the list: a card (or a version) to get, with how many and what it costs
export type NeedLine = {
  index: number;                // the card's spot in the deck
  name: string;
  set: string;
  number: string;
  foil: boolean;
  count: number;                // how many copies to get
  kind: 'card' | 'printing';    // you own none of it, or you own another printing
  each: number | null;          // the price of one copy (null: no price)
  total: number | null;         // each x count (null: no price)
  have: string;                 // for a version: "you own CMM #400", else ""
};

export type CardsToGet = {
  lines: NeedLine[];            // cards first, then versions; dearest first in each
  copies: number;               // every copy in the list
  total: number | null;         // what the priced lines add up to (null: none has a price)
  unpriced: number;             // lines with no price
  basicsLeftOut: number;        // copies of basic lands that were left out
};

// A basic land of any kind (Basic Land, Basic Snow Land, Wastes is a Basic Land too)
export const isBasicLand = (card: { typeLine?: string }): boolean => /\bbasic\b/i.test(card.typeLine ?? '');

type Options = {
  includeVersions: boolean;                    // also count cards where you own another printing
  leaveOutBasics: boolean;                     // leave basic lands out
  eachOf: (index: number) => number | null;    // the price of one copy of the card at this spot
  haveOf: (index: number) => string;           // for a version, which one you own
};

export function cardsToGet(cards: DeckCard[], marks: Mark[], options: Options): CardsToGet {
  const lines: NeedLine[] = [];
  let basicsLeftOut = 0;
  cards.forEach((card, index) => {
    if (card.zone === 'maybe') return;
    const mark = marks[index];
    if (mark === false || mark === undefined) return;
    if (mark === 'printing' && !options.includeVersions) return;
    const count = card.count ?? 1;
    if (options.leaveOutBasics && isBasicLand(card)) { basicsLeftOut += count; return; }
    const each = options.eachOf(index);
    lines.push({
      index, name: card.name, set: card.set, number: card.number, foil: !!card.foil, count,
      kind: mark === 'card' ? 'card' : 'printing',
      each, total: each === null ? null : Math.round(each * count * 100) / 100,
      have: mark === 'printing' ? options.haveOf(index) : '',
    });
  });
  // Cards before versions, then the dearest first (lines with no price last), then by name
  lines.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'card' ? -1 : 1)
    || (b.total ?? -1) - (a.total ?? -1) || a.name.localeCompare(b.name));
  const priced = lines.filter((line) => line.total !== null);
  return {
    lines,
    copies: lines.reduce((sum, line) => sum + line.count, 0),
    total: priced.length === 0 ? null : Math.round(priced.reduce((sum, line) => sum + (line.total ?? 0), 0) * 100) / 100,
    unpriced: lines.length - priced.length,
    basicsLeftOut,
  };
}

// The list as plain text, one card a line: "1 Sol Ring" or, with versions, "1 Sol Ring (CMM) 400"
// (the same shape the deck's .TXT file uses, so a store or another deck site can read it; " *F*" is a foil)
export function cardsToGetText(lines: NeedLine[], withVersions: boolean): string {
  return lines
    .map((line) => (withVersions
      ? `${line.count} ${line.name} (${line.set.toUpperCase()}) ${line.number}${line.foil ? ' *F*' : ''}`
      : `${line.count} ${line.name}`))
    .join('\n');
}
