/* =====================================================================
   APP SETTINGS ROUTES (/settings)
   Mounted behind requireAuth in app.js, so every request has a signed-in
   person in req.user. The settings belong to the person's own account and
   the person is never taken from the request, so nobody can read or
   change anyone else's.
   - GET /settings   the saved settings (or null if none were ever saved)
   - PUT /settings   save the settings (replaces what was saved; a save
                     from an older app that leaves out the price store or
                     the binder views and sort keeps the ones already saved)

   THE THREE PAGE LAYOUTS (left over from when binders had pages of
   pockets; the app no longer shows pages, but installed older apps do use
   these, and the account layout says how every card's "page" and "pocket"
   numbers are counted):
   - phoneLayout and wideLayout: what the app shows on a narrow window
     (a phone) and on a wide one. Each device picks by its window's size.
   - pageLayout: the layout the account's CARDS are stored in (each card's
     page and pocket numbers count in it). The app converts to and from
     it, so a phone and a computer using different layouts still agree on
     where every card is. Once an account has one it is NOT changed by the
     app (a device with out-of-date settings could otherwise change it
     without the cards moving with it, and scramble every binder).
     An older copy of the app sends only pageLayout (no phone or wide
     layout) and means "the one layout in use, and the one cards are
     stored in": that is accepted as before.
   ===================================================================== */

import { Router } from 'express';
import { getSettings, saveSettings } from '../db/accounts.js';
import { handleDbError } from '../middleware/errorHandler.js';

const router = Router();

const THEMES = ['system', 'light', 'dark'];
// The stores whose prices the app can show in the binders
const PRICE_STORES = ['tcgplayer', 'cardkingdom', 'cardmarket'];
const DEFAULT_PRICE_STORE = 'tcgplayer';
// How an opened binder is shown (a list, a grid, or its pockets), and how
// its list and grid are sorted
const VIEWS = ['list', 'grid', 'binder'];
// An opened card list has no pockets, so no Binder view
const LIST_VIEWS = ['list', 'grid'];
const SORTS = ['name', 'added', 'price', 'change', 'color', 'set', 'type', 'rarity', 'value'];
// PRISM's Cards tab sorts without price, and has "shared" (shared cards first)
const PRISM_SORTS = ['shared', 'decks', 'name', 'added', 'color', 'set', 'type', 'rarity', 'value'];
// The sorts of the Binders, Lists, Decks and PRISM pages themselves, and of the Decks
// tab inside a PRISM set (the sort's name, with ":r" after it when reversed). The same
// lists as the app's shelfSort.ts.
const withReversed = (names, fixed) => [...fixed, ...names, ...names.map((n) => `${n}:r`)];
const SHELF_SORTS = {
  // ("value", "colour" and "icon" are the newer binder sorts; "mine", "used" and "change" are kept so an older saved choice still works)
  shelfBinders: withReversed(['name', 'used', 'made', 'cards', 'change', 'value', 'colour', 'icon', 'sharing'], ['mine']),
  shelfLists: withReversed(['name', 'used', 'made', 'cards', 'value', 'icon', 'sharing'], ['mine']),
  shelfDecks: withReversed(['name', 'used', 'made', 'cards', 'format', 'legal', 'bracket', 'missing', 'sharing'], ['mine']),
  shelfPrisms: withReversed(['work', 'name', 'used', 'decks'], ['mine']),
  // By slot and the Decks page's order can't be reversed
  shelfPrismDecks: withReversed(['name', 'common'], ['slot', 'page']),
};
// The "then by" sort of binders, card lists and decks (a sort's name, with ":r" after it when it's the
// other way round, or "none"): the same as the app's THEN_SORTS in binderSort.ts
const THEN_NAMES = ['added', 'price', 'change', 'color', 'set', 'type', 'rarity', 'value'];
const THENS = ['none', ...THEN_NAMES, ...THEN_NAMES.map((n) => `${n}:r`)];
const DEFAULT_VIEW = 'binder';
const DEFAULT_LIST_VIEW = 'list';
const DEFAULT_SORT = 'name';
// The settings an older app doesn't send: each with the values allowed.
// A save that leaves one out keeps the one already saved.
const OPTIONAL = {
  // Which of each store's prices to show
  tcgplayerPrice: ['market', 'mid', 'low', 'high'], cardkingdomPrice: ['retail', 'buy'], cardmarketPrice: ['trend', 'low', 'avg30'],
  priceStore: PRICE_STORES, phoneView: VIEWS, wideView: VIEWS, phoneListView: LIST_VIEWS, wideListView: LIST_VIEWS, binderSort: SORTS,
  // Card lists, decks and PRISM's Cards tab each have their own sort
  listSort: SORTS, deckSort: SORTS, prismSort: PRISM_SORTS,
  binderThen: THENS, listThen: THENS, deckThen: THENS,
  ...SHELF_SORTS,
};
// Optional whole numbers: how many cards sit across the Grid on a phone-sized window (1 to 4) and on a wide one (2 to 12)
const OPTIONAL_COUNTS = { phoneAcross: [1, 6], wideAcross: [2, 12] };
// Optional like the above, but yes or no instead of one of a list
const OPTIONAL_FLAGS = ['binderSortReversed', 'listSortReversed', 'deckSortReversed', 'prismSortReversed', 'sortHeaders', 'comboCheck'];

// A page layout count must be a whole number from 1 to 6
const isCount = (n) => Number.isInteger(n) && n >= 1 && n <= 6;

// Is this a layout: whole numbers across and down, each 1 to 6?
const isLayout = (l) => !!l && typeof l === 'object' && isCount(l.across) && isCount(l.down);
const pick = (l) => ({ across: l.across, down: l.down });

// Check what the app sent. Returns { settings } with only the known fields
// (extras are ignored), or { error } saying what is wrong. "twoLayouts" is
// true when it came from an app that has the phone and wide layouts.
function checkSettings(body) {
  const { theme, hiddenFormats, pageLayout, phoneLayout, wideLayout } = body ?? {};
  if (!THEMES.includes(theme)) return { error: 'Theme must be system, light or dark' };
  if (!Array.isArray(hiddenFormats) || hiddenFormats.length > 100
    || !hiddenFormats.every((f) => typeof f === 'string' && f.length > 0 && f.length < 40)) {
    return { error: 'Hidden formats must be a list of short names' };
  }
  // The optional ones (price store, binder views and sort): when sent,
  // each must be one of its allowed values
  for (const [name, allowed] of Object.entries(OPTIONAL)) {
    const value = body[name];
    if (value !== undefined && !allowed.includes(value)) {
      return { error: `${name} must be one of: ${allowed.join(', ')}` };
    }
  }
  for (const [name, [low, high]] of Object.entries(OPTIONAL_COUNTS)) {
    if (body[name] !== undefined && !(Number.isInteger(body[name]) && body[name] >= low && body[name] <= high)) {
      return { error: `${name} must be a whole number from ${low} to ${high}` };
    }
  }
  for (const name of OPTIONAL_FLAGS) {
    if (body[name] !== undefined && typeof body[name] !== 'boolean') {
      return { error: `${name} must be true or false` };
    }
  }
  if (!isLayout(pageLayout)) {
    return { error: 'Page layout must be whole numbers from 1 to 6 across and down' };
  }
  // The phone and wide layouts come together or not at all
  if ((phoneLayout === undefined) !== (wideLayout === undefined)) {
    return { error: 'Send both the phone layout and the wide layout, or neither' };
  }
  if (phoneLayout !== undefined && (!isLayout(phoneLayout) || !isLayout(wideLayout))) {
    return { error: 'The phone and wide layouts must be whole numbers from 1 to 6 across and down' };
  }
  const settings = { theme, hiddenFormats, pageLayout: pick(pageLayout) };
  for (const name of [...Object.keys(OPTIONAL), ...Object.keys(OPTIONAL_COUNTS), ...OPTIONAL_FLAGS]) {
    if (body[name] !== undefined) settings[name] = body[name];
  }
  if (phoneLayout !== undefined) {
    settings.phoneLayout = pick(phoneLayout);
    settings.wideLayout = pick(wideLayout);
  }
  return { settings, twoLayouts: phoneLayout !== undefined };
}

// What is sent back: the settings and when they were saved
function answer(user) {
  const saved = user?.settings;
  if (!user?.settingsSavedAt || !saved?.theme) return { settings: null, savedAt: null };
  const stored = { across: saved.pageLayout?.across ?? 4, down: saved.pageLayout?.down ?? 4 };
  return {
    settings: {
      theme: saved.theme,
      hiddenFormats: saved.hiddenFormats ?? [],
      priceStore: saved.priceStore ?? DEFAULT_PRICE_STORE,
      // (Left out when never saved, so the app keeps its own)
      ...(saved.tcgplayerPrice !== undefined && { tcgplayerPrice: saved.tcgplayerPrice }),
      ...(saved.cardkingdomPrice !== undefined && { cardkingdomPrice: saved.cardkingdomPrice }),
      ...(saved.cardmarketPrice !== undefined && { cardmarketPrice: saved.cardmarketPrice }),
      phoneView: saved.phoneView ?? DEFAULT_VIEW,
      wideView: saved.wideView ?? DEFAULT_VIEW,
      phoneListView: saved.phoneListView ?? DEFAULT_LIST_VIEW,
      wideListView: saved.wideListView ?? DEFAULT_LIST_VIEW,
      binderSort: saved.binderSort ?? DEFAULT_SORT,
      binderSortReversed: saved.binderSortReversed ?? false,
      // The sorts of card lists, decks and PRISM are left out when never saved
      // (an older account), so the app keeps its own
      ...(saved.listSort !== undefined && { listSort: saved.listSort }),
      ...(saved.listSortReversed !== undefined && { listSortReversed: saved.listSortReversed }),
      ...(saved.deckSort !== undefined && { deckSort: saved.deckSort }),
      ...(saved.deckSortReversed !== undefined && { deckSortReversed: saved.deckSortReversed }),
      ...(saved.binderThen !== undefined && { binderThen: saved.binderThen }),
      ...(saved.listThen !== undefined && { listThen: saved.listThen }),
      ...(saved.deckThen !== undefined && { deckThen: saved.deckThen }),
      ...(saved.prismSort !== undefined && { prismSort: saved.prismSort }),
      ...(saved.prismSortReversed !== undefined && { prismSortReversed: saved.prismSortReversed }),
      ...(saved.shelfBinders !== undefined && { shelfBinders: saved.shelfBinders }),
      ...(saved.shelfLists !== undefined && { shelfLists: saved.shelfLists }),
      ...(saved.shelfDecks !== undefined && { shelfDecks: saved.shelfDecks }),
      ...(saved.shelfPrisms !== undefined && { shelfPrisms: saved.shelfPrisms }),
      ...(saved.shelfPrismDecks !== undefined && { shelfPrismDecks: saved.shelfPrismDecks }),
      // (Left out when never saved, so the app keeps its own)
      ...(saved.phoneAcross !== undefined && { phoneAcross: saved.phoneAcross }),
      ...(saved.wideAcross !== undefined && { wideAcross: saved.wideAcross }),
      sortHeaders: saved.sortHeaders ?? true,
      // The combo check switch (left out when never saved, so the app keeps its own: on)
      ...(saved.comboCheck !== undefined && { comboCheck: saved.comboCheck }),
      pageLayout: stored,
      // Settings saved before there were two layouts: both are the one layout
      phoneLayout: saved.phoneLayout?.across ? pick(saved.phoneLayout) : stored,
      wideLayout: saved.wideLayout?.across ? pick(saved.wideLayout) : stored,
    },
    savedAt: user.settingsSavedAt,
  };
}

router.get('/', async (req, res) => {
  try {
    res.json(answer(await getSettings(req.user.id)));
  } catch (err) {
    handleDbError(err, res);
  }
});

router.put('/', async (req, res) => {
  const checked = checkSettings(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  try {
    // A newer app never changes the layout the cards are stored in once
    // the account has one (see the top of this file): keep the saved one
    // An older app leaves out some settings (the price store, the binder
    // views and sort): keep the ones already saved
    const missing = [...Object.keys(OPTIONAL), ...Object.keys(OPTIONAL_COUNTS), ...OPTIONAL_FLAGS].filter((name) => checked.settings[name] === undefined);
    if (checked.twoLayouts || missing.length > 0) {
      const before = await getSettings(req.user.id);
      const keep = before?.settingsSavedAt && before.settings?.pageLayout?.across && before.settings?.pageLayout?.down;
      if (checked.twoLayouts && keep) checked.settings.pageLayout = pick(before.settings.pageLayout);
      for (const name of missing) {
        if (before?.settings?.[name] !== undefined) checked.settings[name] = before.settings[name];
      }
    }
    res.json(answer(await saveSettings(req.user.id, checked.settings)));
  } catch (err) {
    handleDbError(err, res);
  }
});

export default router;
