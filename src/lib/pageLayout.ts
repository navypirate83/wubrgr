/* =====================================================================
   THE OLD PAGE LAYOUT (nothing on screen uses it any more)
   Binders used to be shown as pages of pockets, with a layout like
   4 across by 4 down chosen in Settings. That view is gone. What is
   left is only what keeps older things working:
   - the ACCOUNT layout: how many spots go to each "page" number when a
     card's spot is named (see cardSpots.ts). The account on the server,
     older installed apps and .csv files all count with it.
   - the phone and wide layouts: older apps read them from the account.
     This app never uses them, and sends them back unchanged (settings.ts).
   All three are kept on this device and start as 4 by 4.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { Dimensions } from 'react-native';
import { storageGet, storageSet } from './storage';
import { SLIM_MENU_MIN_WIDTH } from './layoutSize';

// A layout: pockets across (columns) and down (rows) on each page
export type PageLayout = { across: number; down: number };

// The layout to start with, and the fewest and most pockets each way
export const DEFAULT_LAYOUT: PageLayout = { across: 4, down: 4 };
const LAYOUT_MIN = 1;
const LAYOUT_MAX = 6;

// Where the layouts are kept on this device. "pageLayout" is where the one
// layout was kept before there were two: it's still read, so an old device's
// cards are counted the same way as before.
const OLD_KEY = 'pageLayout';
const PHONE_KEY = 'phoneLayout';
const WIDE_KEY = 'wideLayout';
const ACCOUNT_KEY = 'accountLayout';

// One count made safe: a whole number from 1 to 6 (anything else: the default)
function cleanCount(value: unknown, fallback: number): number {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number >= LAYOUT_MIN && number <= LAYOUT_MAX ? number : fallback;
}

// Any layout made safe (from this device, a settings file or a .csv file)
export function cleanLayout(value: unknown): PageLayout {
  const layout = (value ?? {}) as Partial<PageLayout>;
  return { across: cleanCount(layout.across, DEFAULT_LAYOUT.across), down: cleanCount(layout.down, DEFAULT_LAYOUT.down) };
}

// A layout written as text, like "3x5" (across, then down), for .csv
// files, and read back from that text (null if it isn't one)
export function layoutToText(layout: PageLayout): string {
  return `${layout.across}x${layout.down}`;
}
export function layoutFromText(text: string): PageLayout | null {
  const match = /^\s*(\d+)\s*[x×]\s*(\d+)\s*$/i.exec(text);
  return match ? cleanLayout({ across: match[1], down: match[2] }) : null;
}

// All three layouts
export type Layouts = { phone: PageLayout; wide: PageLayout; account: PageLayout };

// One saved layout, or null if there isn't a usable one
function readSaved(key: string): PageLayout | null {
  try {
    const text = storageGet(key);
    return text ? cleanLayout(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

// The layouts saved on this device. Anything not saved yet starts as the old single layout (or 4 x 4).
export function savedLayouts(): Layouts {
  const old = readSaved(OLD_KEY) ?? { ...DEFAULT_LAYOUT };
  return {
    phone: readSaved(PHONE_KEY) ?? old,
    wide: readSaved(WIDE_KEY) ?? old,
    account: readSaved(ACCOUNT_KEY) ?? old,
  };
}

// Keep new layouts on this device (what the account sent)
export function saveLayouts(next: Layouts): void {
  storageSet(PHONE_KEY, JSON.stringify(cleanLayout(next.phone)));
  storageSet(WIDE_KEY, JSON.stringify(cleanLayout(next.wide)));
  storageSet(ACCOUNT_KEY, JSON.stringify(cleanLayout(next.account)));
}

// How many spots go to each "page" number (the account layout, or a given one)
export function pocketsPerPage(layout: PageLayout = savedLayouts().account): number {
  return layout.across * layout.down;
}

// The layout an older copy of the app was showing here: the phone one on a narrow window, the wide
// one otherwise. Only needed once, to bring this device's saved spots over (binderStorage.ts).
export function layoutShownBefore(): PageLayout {
  const layouts = savedLayouts();
  return Dimensions.get('window').width < SLIM_MENU_MIN_WIDTH ? layouts.phone : layouts.wide;
}
