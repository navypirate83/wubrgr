/* =====================================================================
   THE SITE'S SETTINGS
   The choices on the Settings page:
   - theme: dark, light, or "system" (follow the device's own setting)
   - hiddenFormats: the formats NOT to show in the Search page's Format
     Legality box (the codes, like "pauper"). It lists the hidden ones,
     rather than the shown ones, so a new format Scryfall adds later
     shows up without anyone having to tick it.
   - priceStore: which store's prices to show in the binders (TCGplayer,
     Card Kingdom or Cardmarket; see prices.ts)
   - tcgplayerPrice, cardkingdomPrice and cardmarketPrice: which of each
     store's prices to show (each store remembers its own)
   - phoneListView and wideListView: how an opened card list is shown (list
     or grid) on a narrow window and on a wide one
   - phoneView and wideView: how an opened binder is shown (list or
     grid) on a narrow window and on a wide one, and
     binderSort and binderSortReversed: how the list and grid are sorted,
     and whether the other way round (see binderView.ts). Card lists, decks
     and PRISM's Cards tab each remember their OWN sort the same way
     (listSort, deckSort, prismSort, each with its "Reversed"), so choosing a
     sort in one never changes another. Binders, card lists and decks also
     have a "then by" sort (binderThen, listThen, deckThen) for cards the main
     sort can't tell apart
   - shelfBinders, shelfLists, shelfDecks and shelfPrisms: how the Binders, Lists,
     Decks and PRISM pages sort their own items (see shelfSort.ts), and
     shelfPrismDecks: how the Decks tab inside a PRISM set orders its decks
   - phoneLayout, wideLayout and accountLayout: not on the Settings page.
     They are left over from when binders had pages of pockets (see
     pageLayout.ts). This app keeps them as the account sent them and
     sends them back unchanged, because older installed apps use them.
     The server calls the account one "pageLayout".
   To add a new setting:
     1. add it to the Settings type and DEFAULT_SETTINGS below
     2. read it in currentSettings (from this device) and fromFile (from
        Drive), checking it's a sensible value
     3. keep it on this device in applySettings (and put it into effect
        there, if it changes how the page looks)
     4. add its control to the Settings page (pages/settings)
   Where they're saved:
   - always on this device (so the page is right from the first moment)
   - logged in to the WUBRG'r server: also on the server, with the account
     (GET/PUT /settings), so they follow you to every phone and computer.
     While logged in, the server is used instead of Google Drive. A change
     made while the server can't be reached is marked "needs saving" and
     sent the next time the app syncs.
   - signed in with Google: also in "WUBRGr settings.json" in the
     "MTG Card Binder" folder in Google Drive, so they follow you to other
     computers and phones. A change made while the Google sign-in has run
     out is marked "needs saving" and sent the next time you're signed in.
   - using the site locally: on this device only.
   Pages that use a setting follow changes with hooks/useSettings.ts.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { currentThemeChoice, setThemeChoice, type ThemeChoice } from './theme';
import { storageGet, storageRemove, storageSet } from './storage';
import { isLocalMode } from './binderStorage';
import { isSignedIn, readSettingsFile, writeSettingsFile } from './googleDrive';
import { apiRequest } from './api';
import { DEFAULT_PRICE_STORE, cleanPriceKind, cleanPriceStore, type PriceStore } from './prices';
import {
  ACROSS_KEYS, ACROSS_RANGE, DEFAULT_BINDER_VIEW, DEFAULT_LIST_VIEW, cleanAcross, cleanBinderView, cleanListView, type BinderViewMode, type ListViewMode,
} from './binderViewTypes';
import { DEFAULT_BINDER_SORT, DEFAULT_PRISM_SORT, cleanBinderSort, cleanPrismSort, cleanThenText, type BinderSort, type PrismSort } from './binderSort';
import { isServerSignedIn, SETTINGS_UNSENT_KEY } from './session';
import { parseShelfSort, shelfSortText, type ShelfArea } from './shelfSort';
import { DEFAULT_LAYOUT, cleanLayout, savedLayouts, saveLayouts, type PageLayout } from './pageLayout';

// Every setting, and what each one starts as. ("theme" is the choice:
// dark, light, or "system" to follow the device's own setting.)
export type Settings = {
  theme: ThemeChoice;
  hiddenFormats: string[];
  priceStore: PriceStore;
  tcgplayerPrice: string;          // which of each store's prices to show
  cardkingdomPrice: string;
  cardmarketPrice: string;
  phoneView: BinderViewMode;
  wideView: BinderViewMode;
  phoneListView: ListViewMode;
  wideListView: ListViewMode;
  binderSort: BinderSort;           // binders
  binderSortReversed: boolean;
  listSort: BinderSort;             // card lists
  listSortReversed: boolean;
  deckSort: BinderSort;             // decks
  deckSortReversed: boolean;
  prismSort: PrismSort;             // PRISM's Cards tab
  prismSortReversed: boolean;
  // The "then by" sort of binders, card lists and decks: a sort's name, with ":r" after it when it's
  // the other way round, or "none" (see binderSort.ts)
  binderThen: string;
  listThen: string;
  deckThen: string;
  // How the Binders, Lists, Decks and PRISM pages list their own items (see shelfSort.ts):
  // each is a sort's name, with ":r" after it when it's the other way round
  shelfBinders: string;
  shelfLists: string;
  shelfDecks: string;
  shelfPrisms: string;
  shelfPrismDecks: string;          // the Decks tab inside a PRISM set
  sortHeaders: boolean;            // header bars between groups in the list and grid
  comboCheck: boolean;             // ask Commander Spellbook for a Commander deck's two-card combos (Power bracket window)
  phoneAcross: number;             // cards across the Grid on a phone-sized window (1 to 6)
  wideAcross: number;              // ...and on a wide one (2 to 12)
  phoneLayout: PageLayout;
  wideLayout: PageLayout;
  accountLayout: PageLayout;
};
// How the cards inside a deck start out before the person picks a sort: by Type, then by Color
const DECK_START_SORT: BinderSort = 'type';
const DECK_START_THEN = 'color';
const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  hiddenFormats: [],
  priceStore: DEFAULT_PRICE_STORE,
  tcgplayerPrice: 'market',
  cardkingdomPrice: 'retail',
  cardmarketPrice: 'trend',
  phoneView: DEFAULT_BINDER_VIEW,
  wideView: DEFAULT_BINDER_VIEW,
  phoneListView: DEFAULT_LIST_VIEW,
  wideListView: DEFAULT_LIST_VIEW,
  binderSort: DEFAULT_BINDER_SORT,
  binderSortReversed: false,
  listSort: DEFAULT_BINDER_SORT,
  listSortReversed: false,
  deckSort: DECK_START_SORT,
  deckSortReversed: false,
  prismSort: DEFAULT_PRISM_SORT,
  prismSortReversed: false,
  binderThen: 'none',
  listThen: 'none',
  deckThen: DECK_START_THEN,
  shelfBinders: 'name',
  shelfLists: 'mine',
  shelfDecks: 'mine',
  shelfPrisms: 'mine',
  shelfPrismDecks: 'slot',
  sortHeaders: true,
  comboCheck: true,
  phoneAcross: ACROSS_RANGE.phone.usual,
  wideAcross: ACROSS_RANGE.wide.usual,
  phoneLayout: DEFAULT_LAYOUT,
  wideLayout: DEFAULT_LAYOUT,
  accountLayout: DEFAULT_LAYOUT,
};

// A label written into the settings file, so it's clear what it is, and
// a version number in case its layout changes later
const SETTINGS_APP = 'wubrgr-settings';
const SETTINGS_VERSION = 1;

// Where things are kept on this device: the "needs saving to Drive"
// marker, and the hidden formats (the theme has its own "theme")
const DIRTY_KEY = 'settingsDirty';
// The same kind of marker for the WUBRG'r server (signing out clears it)
const SERVER_DIRTY_KEY = SETTINGS_UNSENT_KEY;
const HIDDEN_FORMATS_KEY = 'hiddenFormats';
const PRICE_STORE_KEY = 'priceStore';
const TCGPLAYER_PRICE_KEY = 'tcgplayerPrice';
const CARDKINGDOM_PRICE_KEY = 'cardkingdomPrice';
const CARDMARKET_PRICE_KEY = 'cardmarketPrice';
const PHONE_VIEW_KEY = 'phoneBinderView';
const WIDE_VIEW_KEY = 'wideBinderView';
const PHONE_LIST_VIEW_KEY = 'phoneListView';
const WIDE_LIST_VIEW_KEY = 'wideListView';
const BINDER_SORT_KEY = 'binderSort';
const SORT_REVERSED_KEY = 'binderSortReversed';
const LIST_SORT_KEY = 'listSort';
const LIST_SORT_REVERSED_KEY = 'listSortReversed';
const DECK_SORT_KEY = 'deckSort';
const DECK_SORT_REVERSED_KEY = 'deckSortReversed';
const PRISM_SORT_KEY = 'prismSort';
const PRISM_SORT_REVERSED_KEY = 'prismSortReversed';
// The "then by" sort of binders, card lists and decks: where each is kept on this device
const THEN_KEYS: Record<'binder' | 'list' | 'deck', string> = { binder: 'binderThen', list: 'listThen', deck: 'deckThen' };
// The sort of each page's own items (Binders, Lists, Decks, PRISM): where each is kept on this device
const SHELF_KEYS: Record<ShelfArea, string> = { binders: 'shelfBinders', lists: 'shelfLists', decks: 'shelfDecks', prisms: 'shelfPrisms', prismdecks: 'shelfPrismDecks' };
// Header bars between groups: kept as "0" when turned off (anything else, or
// nothing saved yet, means on)
const SORT_HEADERS_KEY = 'sortHeaders';
// The combo check (Commander decks' two-card combos): kept as "0" when turned off (anything else, or nothing saved yet, means on)
const COMBO_CHECK_KEY = 'comboCheck';

/* ---------------------------------------------------------------------
   TELLING PAGES ABOUT CHANGES
   --------------------------------------------------------------------- */

// A number that goes up with every change, and the functions to call
let version = 0;
const listeners = new Set<() => void>();
export function onSettingsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function settingsVersion(): number {
  return version;
}
function settingsChanged(): void {
  version++;
  for (const listener of listeners) listener();
}

/* ---------------------------------------------------------------------
   ON THIS DEVICE
   --------------------------------------------------------------------- */

// Keep only a list of short codes (anything else counts as "none hidden")
function cleanCodes(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.length < 40) : [];
}

// The settings as they are now on this device
export function currentSettings(): Settings {
  let hidden: unknown = [];
  try { hidden = JSON.parse(storageGet(HIDDEN_FORMATS_KEY) ?? '[]'); } catch { /* unreadable: none hidden */ }
  const layouts = savedLayouts();
  return {
    ...DEFAULT_SETTINGS,
    theme: currentThemeChoice(),
    hiddenFormats: cleanCodes(hidden),
    priceStore: cleanPriceStore(storageGet(PRICE_STORE_KEY)),
    tcgplayerPrice: cleanPriceKind('tcgplayer', storageGet(TCGPLAYER_PRICE_KEY)),
    cardkingdomPrice: cleanPriceKind('cardkingdom', storageGet(CARDKINGDOM_PRICE_KEY)),
    cardmarketPrice: cleanPriceKind('cardmarket', storageGet(CARDMARKET_PRICE_KEY)),
    phoneView: cleanBinderView(storageGet(PHONE_VIEW_KEY)),
    wideView: cleanBinderView(storageGet(WIDE_VIEW_KEY)),
    phoneListView: cleanListView(storageGet(PHONE_LIST_VIEW_KEY)),
    wideListView: cleanListView(storageGet(WIDE_LIST_VIEW_KEY)),
    binderSort: cleanBinderSort(storageGet(BINDER_SORT_KEY)),
    binderSortReversed: storageGet(SORT_REVERSED_KEY) === '1',
    listSort: savedSortFor('list'),
    listSortReversed: savedSortReversedFor('list'),
    deckSort: savedSortFor('deck'),
    deckSortReversed: savedSortReversedFor('deck'),
    prismSort: savedPrismSort(),
    prismSortReversed: savedPrismSortReversed(),
    binderThen: savedThenFor('binder'),
    listThen: savedThenFor('list'),
    deckThen: savedThenFor('deck'),
    shelfBinders: savedShelfSort('binders'),
    shelfLists: savedShelfSort('lists'),
    shelfDecks: savedShelfSort('decks'),
    shelfPrisms: savedShelfSort('prisms'),
    shelfPrismDecks: savedShelfSort('prismdecks'),
    sortHeaders: storageGet(SORT_HEADERS_KEY) !== '0',
    comboCheck: storageGet(COMBO_CHECK_KEY) !== '0',
    phoneAcross: cleanAcross('phone', storageGet(ACROSS_KEYS.phone)),
    wideAcross: cleanAcross('wide', storageGet(ACROSS_KEYS.wide)),
    phoneLayout: layouts.phone,
    wideLayout: layouts.wide,
    accountLayout: layouts.account,
  };
}

// Just the view an opened binder is shown in (for a narrow window or a
// wide one) and its sort, read straight from this device (quicker than
// reading every setting)
export function savedBinderView(narrow: boolean): BinderViewMode {
  return cleanBinderView(storageGet(narrow ? PHONE_VIEW_KEY : WIDE_VIEW_KEY));
}
export function savedListView(narrow: boolean): ListViewMode {
  return cleanListView(storageGet(narrow ? PHONE_LIST_VIEW_KEY : WIDE_LIST_VIEW_KEY));
}
// The sort of each place that has its own: binders, card lists and decks.
// Lists and decks used to share the binders' sort, so until one of them has
// its own saved choice, it starts as the binders' (nothing seems to jump).
export type SortArea = 'binder' | 'list' | 'deck';
const SORT_KEYS: Record<SortArea, { sort: string; reversed: string }> = {
  binder: { sort: BINDER_SORT_KEY, reversed: SORT_REVERSED_KEY },
  list: { sort: LIST_SORT_KEY, reversed: LIST_SORT_REVERSED_KEY },
  deck: { sort: DECK_SORT_KEY, reversed: DECK_SORT_REVERSED_KEY },
};
// Decks are the exception: a deck that has never had a sort chosen starts as Type, then Color
// (see DECK_START_SORT / DECK_START_THEN below), no matter what the binders use.
export function savedSortFor(area: SortArea): BinderSort {
  if (area === 'deck') return cleanBinderSort(storageGet(DECK_SORT_KEY) ?? DECK_START_SORT);
  return cleanBinderSort(storageGet(SORT_KEYS[area].sort) ?? storageGet(BINDER_SORT_KEY));
}
export function savedSortReversedFor(area: SortArea): boolean {
  if (area === 'deck') return storageGet(DECK_SORT_REVERSED_KEY) === '1';
  return (storageGet(SORT_KEYS[area].reversed) ?? storageGet(SORT_REVERSED_KEY)) === '1';
}
// The "then by" sort of binders, card lists and decks, as text ("price", "price:r" or "none").
// Decks start as "color" until the person picks something (even "none", which is kept).
export function savedThenFor(area: SortArea): string {
  const saved = storageGet(THEN_KEYS[area]);
  return cleanThenText(saved ?? (area === 'deck' ? DECK_START_THEN : undefined));
}
export function savedBinderSort(): BinderSort {
  return savedSortFor('binder');
}
export function savedBinderSortReversed(): boolean {
  return savedSortReversedFor('binder');
}
// PRISM's Cards tab: starts as "Shared first"
export function savedPrismSort(): PrismSort {
  return cleanPrismSort(storageGet(PRISM_SORT_KEY));
}
export function savedPrismSortReversed(): boolean {
  return storageGet(PRISM_SORT_REVERSED_KEY) === '1';
}
// The sort of a page's own items (the Binders, Lists, Decks or PRISM page, or a
// PRISM set's Decks tab), as its saved text. Starts as that place's first sort.
export function savedShelfSort(area: ShelfArea): string {
  const { sort, reversed } = parseShelfSort(area, storageGet(SHELF_KEYS[area]));
  return shelfSortText(sort, reversed);
}
// Are the header bars between groups turned on? (They are, unless turned
// off in Settings.)
export function savedSortHeaders(): boolean {
  return storageGet(SORT_HEADERS_KEY) !== '0';
}

// Put settings into effect on this device, remember them here, and tell
// the pages that use them
function applySettings(settings: Settings): void {
  if (settings.theme !== currentThemeChoice()) setThemeChoice(settings.theme);
  storageSet(HIDDEN_FORMATS_KEY, JSON.stringify(settings.hiddenFormats));
  storageSet(PRICE_STORE_KEY, settings.priceStore);
  storageSet(TCGPLAYER_PRICE_KEY, settings.tcgplayerPrice);
  storageSet(CARDKINGDOM_PRICE_KEY, settings.cardkingdomPrice);
  storageSet(CARDMARKET_PRICE_KEY, settings.cardmarketPrice);
  storageSet(PHONE_VIEW_KEY, settings.phoneView);
  storageSet(WIDE_VIEW_KEY, settings.wideView);
  storageSet(PHONE_LIST_VIEW_KEY, settings.phoneListView);
  storageSet(WIDE_LIST_VIEW_KEY, settings.wideListView);
  storageSet(BINDER_SORT_KEY, settings.binderSort);
  storageSet(SORT_REVERSED_KEY, settings.binderSortReversed ? '1' : '0');
  storageSet(LIST_SORT_KEY, settings.listSort);
  storageSet(LIST_SORT_REVERSED_KEY, settings.listSortReversed ? '1' : '0');
  storageSet(DECK_SORT_KEY, settings.deckSort);
  storageSet(DECK_SORT_REVERSED_KEY, settings.deckSortReversed ? '1' : '0');
  storageSet(PRISM_SORT_KEY, settings.prismSort);
  storageSet(PRISM_SORT_REVERSED_KEY, settings.prismSortReversed ? '1' : '0');
  storageSet(THEN_KEYS.binder, cleanThenText(settings.binderThen));
  storageSet(THEN_KEYS.list, cleanThenText(settings.listThen));
  storageSet(THEN_KEYS.deck, cleanThenText(settings.deckThen));
  storageSet(SHELF_KEYS.binders, settings.shelfBinders);
  storageSet(SHELF_KEYS.lists, settings.shelfLists);
  storageSet(SHELF_KEYS.decks, settings.shelfDecks);
  storageSet(SHELF_KEYS.prisms, settings.shelfPrisms);
  storageSet(SHELF_KEYS.prismdecks, settings.shelfPrismDecks);
  storageSet(SORT_HEADERS_KEY, settings.sortHeaders ? '1' : '0');
  storageSet(COMBO_CHECK_KEY, settings.comboCheck ? '1' : '0');
  storageSet(ACROSS_KEYS.phone, String(cleanAcross('phone', settings.phoneAcross)));
  storageSet(ACROSS_KEYS.wide, String(cleanAcross('wide', settings.wideAcross)));
  saveLayouts({ phone: settings.phoneLayout, wide: settings.wideLayout, account: settings.accountLayout });
  settingsChanged();
}

/* ---------------------------------------------------------------------
   IN GOOGLE DRIVE
   --------------------------------------------------------------------- */

// Pick the settings out of what was saved (a Drive settings file, or the
// server's answer), keeping only sensible values (anything missing or odd
// keeps its current value).
// Layouts: an older save has just one "pageLayout". From the server that
// is the layout the account stores cards in, and it's also what both the
// phone and wide layouts were, so both start as it. From a Drive file it
// was the one layout in use, so both start as it, and the account layout
// is left alone (Drive files don't use it).
function fromFile(data: Record<string, unknown>, from: 'server' | 'drive'): Settings {
  const settings = currentSettings();
  if (data.theme === 'light' || data.theme === 'dark' || data.theme === 'system') settings.theme = data.theme;
  if (Array.isArray(data.hiddenFormats)) settings.hiddenFormats = cleanCodes(data.hiddenFormats);
  // An older save has no price store: keep the one chosen here
  if (data.priceStore !== undefined) settings.priceStore = cleanPriceStore(data.priceStore);
  if (data.tcgplayerPrice !== undefined) settings.tcgplayerPrice = cleanPriceKind('tcgplayer', data.tcgplayerPrice);
  if (data.cardkingdomPrice !== undefined) settings.cardkingdomPrice = cleanPriceKind('cardkingdom', data.cardkingdomPrice);
  if (data.cardmarketPrice !== undefined) settings.cardmarketPrice = cleanPriceKind('cardmarket', data.cardmarketPrice);
  // Likewise the binder views and sort
  if (data.phoneView !== undefined) settings.phoneView = cleanBinderView(data.phoneView);
  if (data.wideView !== undefined) settings.wideView = cleanBinderView(data.wideView);
  if (data.phoneListView !== undefined) settings.phoneListView = cleanListView(data.phoneListView);
  if (data.wideListView !== undefined) settings.wideListView = cleanListView(data.wideListView);
  if (data.binderSort !== undefined) settings.binderSort = cleanBinderSort(data.binderSort);
  if (typeof data.binderSortReversed === 'boolean') settings.binderSortReversed = data.binderSortReversed;
  // Likewise the sorts of card lists, decks and PRISM (an older save has none: keep this device's)
  if (data.listSort !== undefined) settings.listSort = cleanBinderSort(data.listSort);
  if (typeof data.listSortReversed === 'boolean') settings.listSortReversed = data.listSortReversed;
  if (data.deckSort !== undefined) settings.deckSort = cleanBinderSort(data.deckSort);
  if (typeof data.deckSortReversed === 'boolean') settings.deckSortReversed = data.deckSortReversed;
  if (data.prismSort !== undefined) settings.prismSort = cleanPrismSort(data.prismSort);
  if (typeof data.prismSortReversed === 'boolean') settings.prismSortReversed = data.prismSortReversed;
  // Likewise the "then by" sorts (an older save has none: keep this device's)
  if (data.binderThen !== undefined) settings.binderThen = cleanThenText(data.binderThen);
  if (data.listThen !== undefined) settings.listThen = cleanThenText(data.listThen);
  if (data.deckThen !== undefined) settings.deckThen = cleanThenText(data.deckThen);
  // Likewise the sorts of the Binders, Lists, Decks and PRISM pages (checked against what each page offers)
  if (data.shelfBinders !== undefined) settings.shelfBinders = shelfSortText(parseShelfSort('binders', data.shelfBinders).sort, parseShelfSort('binders', data.shelfBinders).reversed);
  if (data.shelfLists !== undefined) settings.shelfLists = shelfSortText(parseShelfSort('lists', data.shelfLists).sort, parseShelfSort('lists', data.shelfLists).reversed);
  if (data.shelfDecks !== undefined) settings.shelfDecks = shelfSortText(parseShelfSort('decks', data.shelfDecks).sort, parseShelfSort('decks', data.shelfDecks).reversed);
  if (data.shelfPrisms !== undefined) settings.shelfPrisms = shelfSortText(parseShelfSort('prisms', data.shelfPrisms).sort, parseShelfSort('prisms', data.shelfPrisms).reversed);
  if (data.shelfPrismDecks !== undefined) settings.shelfPrismDecks = shelfSortText(parseShelfSort('prismdecks', data.shelfPrismDecks).sort, parseShelfSort('prismdecks', data.shelfPrismDecks).reversed);
  // An older save has no header-bars choice: keep the one chosen here
  if (typeof data.sortHeaders === 'boolean') settings.sortHeaders = data.sortHeaders;
  // Likewise the combo check switch (an older save has none: keep the one chosen here)
  if (typeof data.comboCheck === 'boolean') settings.comboCheck = data.comboCheck;
  // Cards across the Grid (an older save has none: keep this device's)
  if (data.phoneAcross !== undefined) settings.phoneAcross = cleanAcross('phone', data.phoneAcross);
  if (data.wideAcross !== undefined) settings.wideAcross = cleanAcross('wide', data.wideAcross);
  const isObject = (v: unknown): v is object => !!v && typeof v === 'object';
  if (isObject(data.pageLayout)) {
    const single = cleanLayout(data.pageLayout);
    settings.phoneLayout = single;
    settings.wideLayout = single;
    if (from === 'server') settings.accountLayout = single;
  }
  if (isObject(data.phoneLayout)) settings.phoneLayout = cleanLayout(data.phoneLayout);
  if (isObject(data.wideLayout)) settings.wideLayout = cleanLayout(data.wideLayout);
  return settings;
}

// What's written into the settings file. "pageLayout" is also written (as
// the wide layout) so an older copy of the app still finds a layout.
// The account layout isn't: it belongs to the server.
function toFile(settings: Settings): Record<string, unknown> {
  const { accountLayout: _account, ...shared } = settings;
  return {
    app: SETTINGS_APP, version: SETTINGS_VERSION, ...shared, pageLayout: settings.wideLayout, savedAt: new Date().toISOString(),
  };
}

// Saves to Drive happen one at a time, in order ("chain" is the last one
// waiting), each sending the settings as they are when its turn comes.
// So quick changes (like ticking several boxes) can't overlap, and the
// settings file is never made twice.
let chain: Promise<void> = Promise.resolve();
function saveToDrive(): Promise<void> {
  const run = chain.then(async () => {
    await writeSettingsFile(toFile(currentSettings()));
    storageRemove(DIRTY_KEY);
  });
  chain = run.catch(() => { /* the caller hears about the problem */ });
  return run;
}

/* ---------------------------------------------------------------------
   ON THE WUBRG'R SERVER
   --------------------------------------------------------------------- */

// What the server sends back: the saved settings (null if none yet)
type ServerSettings = {
  settings: { theme?: unknown; hiddenFormats?: unknown; priceStore?: unknown; tcgplayerPrice?: unknown; cardkingdomPrice?: unknown; cardmarketPrice?: unknown; phoneView?: unknown; wideView?: unknown; phoneListView?: unknown; wideListView?: unknown; binderSort?: unknown; binderSortReversed?: unknown; listSort?: unknown; listSortReversed?: unknown; deckSort?: unknown; deckSortReversed?: unknown; prismSort?: unknown; prismSortReversed?: unknown; shelfBinders?: unknown; shelfLists?: unknown; shelfDecks?: unknown; shelfPrisms?: unknown; shelfPrismDecks?: unknown; sortHeaders?: unknown; comboCheck?: unknown; phoneAcross?: unknown; wideAcross?: unknown; pageLayout?: unknown; phoneLayout?: unknown; wideLayout?: unknown } | null;
};

// Send the settings as they are now to the account on the server
async function saveToServer(): Promise<void> {
  const { theme, hiddenFormats, priceStore, tcgplayerPrice, cardkingdomPrice, cardmarketPrice, phoneView, wideView, phoneListView, wideListView, binderSort, binderSortReversed, listSort, listSortReversed, deckSort, deckSortReversed, prismSort, prismSortReversed, binderThen, listThen, deckThen, shelfBinders, shelfLists, shelfDecks, shelfPrisms, shelfPrismDecks, sortHeaders, comboCheck, phoneAcross, wideAcross, phoneLayout, wideLayout, accountLayout: stored } = currentSettings();
  await apiRequest('/settings', {
    method: 'PUT',
    body: { theme, hiddenFormats, priceStore, tcgplayerPrice, cardkingdomPrice, cardmarketPrice, phoneView, wideView, phoneListView, wideListView, binderSort, binderSortReversed, listSort, listSortReversed, deckSort, deckSortReversed, prismSort, prismSortReversed, binderThen, listThen, deckThen, shelfBinders, shelfLists, shelfDecks, shelfPrisms, shelfPrismDecks, sortHeaders, comboCheck, phoneAcross, wideAcross, pageLayout: stored, phoneLayout, wideLayout },
  });
  storageRemove(SERVER_DIRTY_KEY);
}

// Where a change was saved, for the Settings page to say
export type SavedWhere = 'server' | 'drive' | 'device' | 'not-yet';

// Change some settings: put them into effect straight away, then save
// them to Google Drive (when signed in). Resolves with where they were
// saved; if Drive couldn't be reached, they're kept on this device and
// marked "needs saving" (and the error is passed on).
export async function changeSettings(changes: Partial<Settings>): Promise<SavedWhere> {
  applySettings({ ...currentSettings(), ...changes });
  // Logged in to the server: the account keeps them
  if (isServerSignedIn()) {
    storageSet(SERVER_DIRTY_KEY, 'yes');
    await saveToServer();
    return 'server';
  }
  if (isLocalMode()) return 'device';
  storageSet(DIRTY_KEY, 'yes');
  if (!isSignedIn()) return 'not-yet';
  await saveToDrive();
  return 'drive';
}

// Bring the settings up to date with the account on the server (when
// logged in), otherwise with Google Drive (after signing in, or when a
// page opens while signed in).
// On the server:
// - a change on this device that hasn't reached the server yet: SEND it
// - the account has no settings yet (first login): SEND this device's
// - otherwise: FETCH them (they may have been changed on another device)
// With Google Drive:
// - a change on this device that hasn't reached Drive yet: SEND it
// - otherwise: FETCH the settings from Drive (they may have been changed
//   on another computer) and put them into effect here
// (Not signed in, or used locally: nothing to do.)
export async function syncSettings(): Promise<void> {
  if (isServerSignedIn()) {
    if (storageGet(SERVER_DIRTY_KEY)) {
      await saveToServer();
      return;
    }
    const saved = (await apiRequest<ServerSettings>('/settings')).settings;
    if (!saved) {
      await saveToServer();
      return;
    }
    applySettings(fromFile(saved as Record<string, unknown>, 'server'));
    return;
  }
  if (isLocalMode() || !isSignedIn()) return;
  if (storageGet(DIRTY_KEY)) {
    await saveToDrive();
    return;
  }
  const data = await readSettingsFile();
  if (data) applySettings(fromFile(data, 'drive'));
}
