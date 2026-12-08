/* =====================================================================
   THE PRICES REMEMBERED FROM LAST TIME
   So that binders open already priced (and already in order), the app
   remembers every price it has looked up. This file is that memory and
   its rules. Saving it on the device is done by priceSaving.ts.
   The rules:
   - A newer price replaces an older one. Nothing is thrown away just
     because it is old, or because a download failed.
   - A screen takes its prices when you open it and holds on to them.
     Newer ones that arrive while you look are remembered for your next
     visit, so cards and binders don't move around under your finger.
     A card the screen had no price for yet is filled in straight away.
   Plain TypeScript with no React in it.
   ===================================================================== */

import type { PriceBook, PriceEntry } from './prices';
import type { ScryfallCard } from './scryfall';

// The most printings remembered. Past this, the ones not looked up for the longest are dropped.
export const MAX_REMEMBERED = 10000;

// One printing's memory: its card details, and its line from the price file (when there was one)
type Remembered = { print: ScryfallCard; entry?: PriceEntry };
// The memory, by "set/number" in lowercase (like "m11/146")
const memory = new Map<string, Remembered>();

// Remember what has just been downloaded. "book" is the price file lines that arrived; a printing with
// no line in it keeps the line it already had (a set's file may simply have failed to download).
export function rememberPrices(printings: Iterable<[string, ScryfallCard]>, book?: PriceBook): void {
  for (const [key, print] of printings) {
    const entry = book?.get(print.id) ?? memory.get(key)?.entry;
    // Taken out and put back, so the list stays in order from longest ago to most recent
    memory.delete(key);
    memory.set(key, { print, entry });
  }
  while (memory.size > MAX_REMEMBERED) memory.delete(memory.keys().next().value as string);
}

// What is remembered about one printing, if anything
export function rememberedPrinting(key: string): Remembered | undefined {
  return memory.get(key);
}

// The names to look cards up by, from a list like "m11/146|plst/CSP-145". Always lowercase, because that is how
// the memory files them, and some card numbers have capital letters in them ("CSP-145" on cards from The List).
export function priceKeys(signature: string): string[] {
  return signature ? signature.toLowerCase().split('|') : [];
}

// What one screen is showing: it fills up from the memory and then keeps what it has
export type PriceView = { printings: Map<string, ScryfallCard>; book: PriceBook };

export function newPriceView(): PriceView {
  return { printings: new Map(), book: new Map() };
}

// Add to a screen's view the cards it doesn't have yet. What it already has is left alone,
// even if the memory has something newer.
export function fillPriceView(view: PriceView, keys: string[]): void {
  for (const key of keys) {
    if (view.printings.has(key)) continue;
    const found = memory.get(key);
    if (!found) continue;
    view.printings.set(key, found.print);
    if (found.entry) view.book.set(found.print.id, found.entry);
  }
}

// The whole memory in a form that can be saved, and putting a saved one back. Anything
// remembered since the app started is newer than the saved copy, so it is not overwritten.
export type SavedPrices = [string, Remembered][];

export function exportPrices(): SavedPrices {
  return [...memory];
}

export function restorePrices(saved: unknown): void {
  if (!Array.isArray(saved)) return;
  const newer = [...memory];
  memory.clear();
  for (const row of saved) {
    // Anything that isn't a [key, { print }] pair is skipped, so a damaged save can't break prices
    if (Array.isArray(row) && typeof row[0] === 'string' && row[1]?.print?.id) memory.set(row[0], row[1]);
  }
  for (const [key, value] of newer) {
    memory.delete(key);
    memory.set(key, value);
  }
}

// Forget everything (for "Reset device memory", and for tests)
export function forgetPrices(): void {
  memory.clear();
}
