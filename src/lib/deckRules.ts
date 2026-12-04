/* =====================================================================
   WHICH CARDS BREAK THE DECK'S RULES, AND THE DECK CHECK
   A deck screen marks every card that breaks a rule of the deck's format
   with a teal border and a "!", and the "Deck check" list says what is
   wrong, rule by rule, with the cards. The rules the app can tell:
     - banned: the card is banned in the deck's format
     - copies: more copies of the card than the format allows (the sideboard
       counts with the main deck; basic lands never break this; a few real
       cards, like Relentless Rats, are allowed any number, so for them this
       mark is a reminder, not a verdict)
     - identity: in a Commander-style deck, the card has a color that the
       commander(s) don't (its "color identity" is saved with each deck card)
     - value: Tiny Leaders only, the card's mana value is over 3
   Plus the deck's SIZE (too many cards, or too big a sideboard), which belongs
   to the deck, not to a card (see deckLegality.ts).
   Cards on the Maybe board are only ideas, so they are never marked or counted.
   The command zone's own cards are not checked for color identity (they ARE
   the identity).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { skipsCopyWarning, type DeckFormat } from './deckFormats.ts';
import { sizeProblems } from './deckLegality.ts';
import type { Deck, DeckCard } from './deckStorage';

// The ways a card can break a rule
export type Break = 'banned' | 'copies' | 'identity' | 'value';

// How many copies one entry stands for (no count: one)
const copies = (card: { count?: number }) => (Number.isInteger(card.count) && card.count! >= 1 ? card.count! : 1);

// A saved color identity ("WU", or "C" for none) as a list of letters
function lettersOf(saved: string | undefined): string[] | null {
  if (saved === undefined || saved === '') return null;   // never saved: unknown
  return saved === 'C' ? [] : saved.split('').filter((c) => 'WUBRG'.includes(c));
}

// The deck's color identity: every color of the cards in its command zone put
// together, as letters in W U B R G order. null when the format has no command
// zone, or no commander has been chosen yet (or its identity isn't known yet).
export function deckIdentity(deck: Pick<Deck, 'cards'>, format: DeckFormat): string[] | null {
  if (!format.command) return null;
  const chosen = deck.cards.filter((c) => c.zone === 'command');
  if (chosen.length === 0) return null;
  const all = new Set<string>();
  for (const card of chosen) {
    const letters = lettersOf(card.extra?.['Color identity']);
    if (letters === null) return null;
    letters.forEach((l) => all.add(l));
  }
  return [...all].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
}

// What each card of the deck breaks: a map from the card's place in deck.cards to its list (cards that
// break nothing aren't in the map). "isBanned" says whether a card name is banned in the deck's format.
export function cardBreaks(deck: Pick<Deck, 'cards'>, format: DeckFormat, isBanned: (name: string) => boolean): Map<number, Break[]> {
  const found = new Map<number, Break[]>();
  const mark = (index: number, reason: Break) => found.set(index, [...(found.get(index) ?? []), reason]);
  // How many copies of each name sit in the main deck, command zone and sideboard together
  const total = new Map<string, number>();
  for (const card of deck.cards) {
    if (card.zone === 'maybe') continue;
    const name = card.name.trim().toLowerCase();
    total.set(name, (total.get(name) ?? 0) + copies(card));
  }
  const identity = deckIdentity(deck, format);
  deck.cards.forEach((card: DeckCard, index) => {
    if (card.zone === 'maybe') return;
    if (isBanned(card.name)) mark(index, 'banned');
    if ((total.get(card.name.trim().toLowerCase()) ?? 0) > format.copyLimit && !skipsCopyWarning(card.name)) mark(index, 'copies');
    if (identity && card.zone !== 'command') {
      const wanted = lettersOf(card.extra?.['Color identity']);
      if (wanted && wanted.some((letter) => !identity.includes(letter))) mark(index, 'identity');
    }
    if (format.maxManaValue !== undefined) {
      const value = Number(card.extra?.['Mana value']);
      if (card.extra?.['Mana value'] !== undefined && card.extra['Mana value'] !== '' && Number.isFinite(value) && value > format.maxManaValue) mark(index, 'value');
    }
  });
  return found;
}

// The words for one rule, for the format
export function breakText(reason: Break, format: DeckFormat, identity: string[] | null): string {
  if (reason === 'banned') return `Banned in ${format.name}`;
  if (reason === 'copies') return `More than ${format.copyLimit} ${format.copyLimit === 1 ? 'copy' : 'copies'} (${format.name} allows ${format.copyLimit})`;
  if (reason === 'identity') return `Outside the commander's colors${identity ? ` (${identity.length ? identity.join(' ') : 'colorless'})` : ''}`;
  return `Mana value over ${format.maxManaValue}`;
}

// The Deck check: what is wrong with the deck as a whole (its size) and then each rule that cards break,
// with those cards' names (each name once). Nothing in it when the deck follows every rule.
export type DeckCheck = { size: string[]; rules: { reason: Break; text: string; cards: string[] }[] };
export function deckCheck(deck: Pick<Deck, 'cards'>, format: DeckFormat, isBanned: (name: string) => boolean): DeckCheck {
  const breaks = cardBreaks(deck, format, isBanned);
  const identity = deckIdentity(deck, format);
  const rules: DeckCheck['rules'] = [];
  for (const reason of ['banned', 'copies', 'identity', 'value'] as Break[]) {
    const names: string[] = [];
    for (const [index, reasons] of breaks) {
      if (reasons.includes(reason) && !names.includes(deck.cards[index].name)) names.push(deck.cards[index].name);
    }
    if (names.length > 0) rules.push({ reason, text: breakText(reason, format, identity), cards: names });
  }
  return { size: sizeProblems(deck, format), rules };
}
