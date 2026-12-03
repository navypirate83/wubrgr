/* =====================================================================
   EDITING A CARD YOU OWN (shared, plain TypeScript)
   What the card screen's Edit mode can change about a card in a binder,
   a list or a deck: its finish (not foil, foil or etched), its language
   (and so its picture) and its CONDITION. The number of copies has its
   own code (see withCount in binderStorage.ts).
   - A card's condition is kept in its notes ("extra") under the name
     "Condition", the same column a ManaBox .csv file has. That means it
     is saved with the card on this device, goes to your account on the
     server with every other note, and comes out again in a downloaded
     file. The values are ManaBox's words (near_mint...), and these are
     the names shown on screen.
   - A card with no condition saved is shown as Near Mint.
   This file imports only types, so it can be tested on its own.
   ===================================================================== */

import type { BinderCard } from './binderStorage';
import type { Finish } from './cards';
import type { ScryfallCard } from './scryfall';

/* ---------- condition ---------- */

// The six conditions, best first: what's saved, its full name (shown in the
// drop box) and its short form (shown on the card's info line)
export const CONDITIONS: { code: string; label: string; short: string }[] = [
  { code: 'mint', label: 'Mint', short: 'M' },
  { code: 'near_mint', label: 'Near Mint', short: 'NM' },
  { code: 'lightly_played', label: 'Lightly Played', short: 'LP' },
  { code: 'moderately_played', label: 'Moderately Played', short: 'MP' },
  { code: 'heavily_played', label: 'Heavily Played', short: 'HP' },
  { code: 'damaged', label: 'Damaged', short: 'Dmg' },
];

// Other ways a condition gets written in the files people upload
const CONDITION_ALIASES: Record<string, string> = {
  m: 'mint', nm: 'near_mint', lp: 'lightly_played', light_played: 'lightly_played', slightly_played: 'lightly_played',
  mp: 'moderately_played', moderate_played: 'moderately_played', hp: 'heavily_played', heavy_played: 'heavily_played',
  dmg: 'damaged', poor: 'damaged',
};

// A condition as written anywhere, as one of the six codes (anything
// unknown or missing counts as near mint)
export function normalizeCondition(value: string | undefined): string {
  const code = (value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (CONDITIONS.some((c) => c.code === code)) return code;
  return CONDITION_ALIASES[code] ?? 'near_mint';
}

// A card's condition, as its code
export function conditionOf(card: BinderCard): string {
  return normalizeCondition(card.extra?.Condition);
}

// The full name shown for a condition code
export function conditionLabel(code: string): string {
  return CONDITIONS.find((c) => c.code === code)?.label ?? 'Near Mint';
}

// The short form of a condition code (M, NM, LP, MP, HP, Dmg)
export function conditionShort(code: string): string {
  return CONDITIONS.find((c) => c.code === code)?.short ?? 'NM';
}

/* ---------- making a change ---------- */

// A change to make to a card. A "null" takes that thing away (no foil, no
// language note, no note of that name).
export type CardEdit = {
  set?: string;                    // another printing: its set code...
  number?: string;                 // ...its collector number...
  face?: number;                   // ...and which side shows (0 front, 1 back)
  foil?: boolean;
  lang?: string | null;
  image?: string;
  extra?: Record<string, string | null>;
};

// The card with the change made (a new object: the card given isn't changed)
export function applyEdit<T extends BinderCard>(card: T, edit: CardEdit): T {
  const next: T = { ...card };
  if (edit.set !== undefined) next.set = edit.set;
  if (edit.number !== undefined) next.number = edit.number;
  if (edit.face !== undefined) next.face = edit.face;
  if (edit.foil !== undefined) {
    if (edit.foil) next.foil = true;
    else delete next.foil;
  }
  if (edit.lang !== undefined) {
    if (edit.lang) next.lang = edit.lang;
    else delete next.lang;
  }
  if (edit.image) next.image = edit.image;
  if (edit.extra) {
    const extra = { ...(card.extra ?? {}) };
    for (const [name, value] of Object.entries(edit.extra)) {
      if (value === null) delete extra[name];
      else extra[name] = value;
    }
    next.extra = extra;
  }
  // A different PRINTING or FINISH is a different card with a different
  // price, so the "price when it was added" no longer applies: it is taken
  // off here, and the app writes today's price in its place (see
  // addedPrice.ts). Changing only the language or condition keeps it.
  // (The names are written out, not imported, so this file stays free of imports.)
  const finishNow = (c: BinderCard) => `${c.foil ? 'foil' : 'plain'}${c.extra?.Foil === 'etched' ? ' etched' : ''}`;
  const printingChanged = next.set !== card.set || next.number !== card.number;
  if (printingChanged || finishNow(next) !== finishNow(card)) {
    const { 'Purchase price': _price, 'Purchase price currency': _currency, 'Added prices': _all, ...kept } = next.extra ?? {};
    if (next.extra) next.extra = kept;
  }
  return next;
}

// The change that gives a card this finish ("etched" is a foil card with the note Foil = etched)
export function finishEdit(finish: Finish): CardEdit {
  return { foil: finish !== 'nonfoil', extra: { Foil: finish === 'etched' ? 'etched' : null } };
}

// The change that gives a card this condition
export function conditionEdit(code: string): CardEdit {
  return { extra: { Condition: normalizeCondition(code) } };
}

/* ---------- finding a printing in the list of versions ---------- */

// Does this printing match what was typed in the versions' search box? Every
// word typed must be somewhere in the printing's set name, set code or
// collector number (capitals don't matter), so "ice 12" finds number 12 of a
// set with "ice" in its name.
export function matchesVersion(version: Pick<ScryfallCard, 'set' | 'set_name' | 'collector_number'>, typed: string): boolean {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = `${version.set_name} ${version.set} ${version.collector_number}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

// The change that puts a card in this language, with that language's picture
// (English is the card's usual, so it has no language note)
export function languageEdit(lang: string, image: string | null): CardEdit {
  return { lang: lang === 'en' ? null : lang, ...(image ? { image } : {}) };
}
