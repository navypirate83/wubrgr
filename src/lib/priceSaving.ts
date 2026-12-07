/* =====================================================================
   SAVING THE REMEMBERED PRICES ON THIS DEVICE
   Keeps priceMemory.ts's memory when the app is closed. It goes in the
   same place as the saved card information (cardCache.ts on a phone,
   cardCache.web.ts on the website), because it can be several megabytes.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { readSaved, writeSaved } from './cardCache';
import { exportPrices, forgetPrices, rememberPrices, restorePrices, type SavedPrices } from './priceMemory';
import type { PriceBook } from './prices';
import type { ScryfallCard } from './scryfall';

// The name the memory is saved under
const KEY = 'price-memory';
// Several screens can bring prices in at once, so wait a moment and write once
const WRITE_AFTER_MS = 1500;
let timer: ReturnType<typeof setTimeout> | null = null;

// Read the saved prices when the app starts. If reading is slow, the app stops waiting after this
// long and opens anyway (the prices are still put in memory when they do arrive).
const WAIT_MS = 3000;

export function loadSavedPrices(): Promise<void> {
  const read = readSaved<SavedPrices>(KEY).then((saved) => { if (saved) restorePrices(saved.data); });
  return Promise.race([read, new Promise<void>((resolve) => setTimeout(resolve, WAIT_MS))]);
}

// Remember newly downloaded prices, and save them shortly after
export function keepPrices(printings: Iterable<[string, ScryfallCard]>, book?: PriceBook): void {
  rememberPrices(printings, book);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void writeSaved(KEY, exportPrices(), Date.now());
  }, WRITE_AFTER_MS);
}

// Forget the remembered prices ("Reset device memory"). The saved copy is deleted along with the
// other card information; this stops a waiting save from writing it back.
export function dropPrices(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  forgetPrices();
}
