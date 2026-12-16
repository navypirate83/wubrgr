/* =====================================================================
   THE DETAILS SAVED WITH EACH CARD
   Sorting a binder by color, rarity, type, set age or mana value needs
   to know those things about every card. They're saved WITH the card, in
   its "extra" notes (the same place a .csv file's Rarity and Set name
   go), so they travel in the binder's .csv and .json files and on the
   server, and a sort never has to wait for a lookup on the internet:
     - Set name     the set's full name        like "Dominaria United"
     - Rarity       common, uncommon, rare, mythic, special or bonus
     - Colors       the card's colors as letters in W U B R G order,
                    like "WU", or "C" for colorless
     - Type         the front side's type line  like "Artifact Creature — Golem"
     - Mana value   the casting cost's total    like "4" (0 for a land)
     - Released     when the set came out       like "2022-09-09"
     - Mana cost    the casting cost            like "{1}{U}{U}" ("none" for
                    a card with no cost, like a land), drawn as Scryfall's
                    symbols in the List view
   A card added in the Card Finder, or from a Scryfall picture dropped on
   a binder, gets them at once. A card made before this (or from an
   uploaded file) gets them filled in the first time its binder is opened,
   from one lookup on Scryfall (see fillDetails).
   Plain TypeScript with no React in it.
   ===================================================================== */

import type { ScryfallCard } from './scryfall';
import type { BinderCard, BinderCards } from './binderStorage';
import type { Finish } from './cards';

/* ---------------------------------------------------------------------
   READING A PRINTING'S DETAILS
   --------------------------------------------------------------------- */

// The casting cost's symbols, like "{1}{U}{U}" -> ["1", "U", "U"]
function symbolsOf(cost: string | undefined): string[] {
  return [...(cost ?? '').matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
}

// The card's mana cost (a two-sided card's is on its front side)
export function costOf(print: ScryfallCard): string | undefined {
  return print.mana_cost || print.card_faces?.[0]?.mana_cost;
}

// The card's colors, like ["W", "U"], in W U B R G order. Scryfall's own
// list if the card has it; otherwise worked out from the casting cost
// (which misses the rare card with a color but no cost).
export function colorsOf(print: ScryfallCard): string[] {
  let found = print.colors ?? print.card_faces?.[0]?.colors;
  if (!found) {
    const letters = new Set<string>();
    for (const symbol of symbolsOf(costOf(print))) {
      for (const letter of symbol.split('/')) if (letter.length === 1 && 'WUBRG'.includes(letter)) letters.add(letter);
    }
    found = [...letters];
  }
  return [...found].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
}

// The mana value: Scryfall's own number if the card has it; otherwise
// added up from the cost (a number counts as itself, a color as 1, X as 0,
// and a "2/W" choice as 2)
export function manaValueOf(print: ScryfallCard): number {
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

// The card's type line, front side only, like "Artifact Creature — Golem"
export function typeLineOf(print: ScryfallCard): string {
  return (print.type_line ?? print.card_faces?.[0]?.type_line ?? '').split('//')[0].trim();
}

/* ---------------------------------------------------------------------
   THE DETAILS AS SAVED WITH A CARD (all text, like the rest of "extra")
   --------------------------------------------------------------------- */

// The other name printed on a reskinned card ("Ronin's Arsenal" on Conqueror's
// Flail), or undefined for a card that wears its real name. A two-sided card's
// is read from its front side. (Scryfall only sends one when it's different.)
export function flavorNameOf(print: ScryfallCard): string | undefined {
  return print.flavor_name || print.card_faces?.[0]?.flavor_name || undefined;
}

// The name PRINTED on a card you own: its other name when it has one, else
// its real name. Used wherever the card is shown, so the card on screen
// reads like the card in your hand. ("Printed name" is saved with the card.)
export function printedNameOf(card: BinderCard): string {
  return card.extra?.['Printed name'] || card.name;
}

// The notes a card should carry, from its printing
export function detailsOf(print: ScryfallCard): Record<string, string> {
  const details: Record<string, string> = { 'Set name': print.set_name };
  const printed = flavorNameOf(print);
  if (printed) details['Printed name'] = printed;
  if (print.rarity) details.Rarity = print.rarity;
  details.Colors = colorsOf(print).join('') || 'C';
  const type = typeLineOf(print);
  if (type) details.Type = type.slice(0, 190);
  details['Mana value'] = String(manaValueOf(print));
  if (print.released_at) details.Released = print.released_at;
  details['Mana cost'] = costOf(print) || 'none';
  return details;
}

// A printing's color identity as it is saved with a DECK card: its letters in W U B R G order, like "WU", or "C"
// for none. (Only deck cards carry it: a deck's rules need it, a binder's sorts don't.)
// When the card came WITHOUT a color identity (the server used to trim it away), this says nothing ("") instead
// of "C": a card saved as colorless passes every deck's color rule, so a guess here hid real rule breaks.
export function identityNote(print: ScryfallCard): string {
  if (!Array.isArray(print.color_identity)) return '';
  const letters = [...print.color_identity].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
  return letters.join('') || 'C';
}

// What a deck card's saved color identity should become, or null when it is already right (or can't be known).
// "saved" is what the card has now (nothing, or "C"), "colors" its saved Colors ("B", "WU", or "C"), "print" its
// printing. The printing's own identity wins; without it a card that HAS colors can't be colorless, so its colors
// are the best answer there is (a card's identity always includes its colors).
export function identityToSave(saved: string | undefined, colors: string | undefined, print: ScryfallCard): string | null {
  const real = identityNote(print);
  const fromColors = colors && colors !== 'C' ? colors : '';
  const known = real || fromColors;
  return known && known !== saved ? known : null;
}

// The ones sorting needs: does this card have all of them?
const NEEDED = ['Rarity', 'Colors', 'Type', 'Mana value', 'Released', 'Mana cost'] as const;
export function needsDetails(card: BinderCard): boolean {
  return NEEDED.some((name) => !card.extra?.[name]);
}

// What's saved with a card, read back as numbers and lists for sorting
// (anything not saved is left out)
export type StoredDetails = { rarity?: string; colors?: string[]; type?: string; cmc?: number; released?: string; cost?: string };
// Saved colors like "BWU" (from a file or an older save, in any order) as a list in the usual W U B R G
// order, each color once: ["W", "U", "B"]. So the same colors are always the same group when sorting,
// and are always drawn in the same order.
export function colorLetters(saved: string): string[] {
  return [...new Set(saved.split('').filter((c) => 'WUBRG'.includes(c)))].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
}
export function storedDetails(card: BinderCard): StoredDetails {
  const extra = card.extra ?? {};
  const out: StoredDetails = {};
  if (extra.Rarity) out.rarity = extra.Rarity.toLowerCase();
  if (extra.Colors) out.colors = extra.Colors === 'C' ? [] : colorLetters(extra.Colors);
  if (extra.Type) out.type = extra.Type;
  if (extra['Mana value'] !== undefined && extra['Mana value'] !== '' && Number.isFinite(Number(extra['Mana value']))) out.cmc = Number(extra['Mana value']);
  if (extra.Released) out.released = extra.Released;
  // The casting cost, like "{2}{R/W}" (saved as "none" for a card with no cost)
  if (extra['Mana cost'] && extra['Mana cost'] !== 'none') out.cost = extra['Mana cost'];
  return out;
}

// A card's finish: not foil, foil, or etched foil (kept as a foil card with
// the note "etched": see the Foil column of a binder file)
export function finishOf(card: BinderCard): Finish {
  return card.foil ? (card.extra?.Foil === 'etched' ? 'etched' : 'foil') : 'nonfoil';
}

// The Card Finder address's "foil=" for a card ("1", "etched", or none)
export function finishParam(card: BinderCard): string | undefined {
  const finish = finishOf(card);
  return finish === 'etched' ? 'etched' : finish === 'foil' ? '1' : undefined;
}

// A card's casting cost and type line for the List view. A list's card has
// its own; a binder's has them saved with its details. (Either can be
// empty, like the cost of a land.)
export function costAndTypeOf(card: BinderCard): { manaCost: string; typeLine: string } {
  const own = card as BinderCard & { manaCost?: string; typeLine?: string };
  const saved = card.extra?.['Mana cost'];
  return {
    manaCost: own.manaCost || (saved && saved !== 'none' ? saved : ''),
    typeLine: own.typeLine || card.extra?.Type || '',
  };
}

// A card with its details added from its printing. What the card already
// has is kept (like a Rarity from an uploaded file); only what's missing
// is filled in.
export function withDetails(card: BinderCard, print: ScryfallCard): BinderCard {
  return { ...card, extra: { ...detailsOf(print), ...card.extra } };
}

// Fill in the missing details of a binder's cards from their printings
// (looked up by "set/number" in lowercase). Returns the new set of cards,
// or null if nothing needed filling (or no printing was found for the
// cards that did).
export function fillDetails(cards: BinderCards, printings: Map<string, ScryfallCard>): BinderCards | null {
  let changed = false;
  const next: BinderCards = {};
  for (const [key, card] of Object.entries(cards)) {
    const print = needsDetails(card) ? printings.get(`${card.set}/${card.number}`.toLowerCase()) : undefined;
    if (print) {
      next[key] = withDetails(card, print);
      changed = true;
    } else {
      next[key] = card;
    }
  }
  return changed ? next : null;
}
