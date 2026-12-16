/* =====================================================================
   HOW A BINDER IS SHOWN (List or Grid) AND HOW IT IS SORTED
   An opened binder can be looked at two ways: a list, or a grid of card
   pictures (see binderViewTypes.ts). The choice is remembered separately
   for a narrow window (a phone) and a wide one (a computer or tablet),
   and starts as the grid. The sort of
   the list and grid (see binderSort.ts) is one choice for both. Binders, card
   lists, decks and PRISM's Cards tab each remember their own sort.
   The Grid view shows a chosen number of cards across (see below).
   These aren't on the Settings page: tapping the switch inside a binder
   changes them. But they ARE settings underneath, so they're saved with
   the account (or Google Drive) and follow you to your other devices
   (see settings.ts).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { changeSettings, onSettingsChange, savedBinderView, savedListView, savedPrismSort, savedPrismSortReversed, savedSortFor, savedSortReversedFor, savedSortHeaders, savedThenFor, type SortArea } from './settings';
import { storageGet, storageSet } from './storage';
import { Dimensions } from 'react-native';
import { SLIM_MENU_MIN_WIDTH } from './layoutSize';
import { ACROSS_KEYS, ACROSS_RANGE, cleanAcross, type BinderViewMode, type ListViewMode } from './binderViewTypes';
import { canReverse, canReverseThen, parseThen, thenText, type BinderSort, type PrismSort, type ThenSort, canReversePrism } from './binderSort';

// Is the window phone-sized right now? (The same cut-off the app uses to switch from the
// bottom tabs to a side menu, so "phone" means the same thing everywhere.)
function onPhoneSize(): boolean {
  return Dimensions.get('window').width < SLIM_MENU_MIN_WIDTH;
}

// The view for this window's size (narrow or wide)
export function binderViewMode(): ListViewMode {
  return savedBinderView(onPhoneSize());
}

// The view for an opened card LIST (a list or a grid), for this window's
// size. Chosen separately from the binders' view.
export function listViewMode(): ListViewMode {
  return savedListView(onPhoneSize());
}
export function setListViewMode(mode: BinderViewMode): void {
  changeSettings(onPhoneSize() ? { phoneListView: mode } : { wideListView: mode }).catch(() => { /* kept on this device */ });
}

// The sort chosen, and whether it's the other way round. Binders, card lists,
// decks and PRISM's Cards tab each have their own.
export function binderSort(): BinderSort {
  return savedSortFor('binder');
}
export function binderSortReversed(): boolean {
  return savedSortReversedFor('binder');
}
export function listSort(): BinderSort {
  return savedSortFor('list');
}
export function listSortReversed(): boolean {
  return savedSortReversedFor('list');
}
export function deckSort(): BinderSort {
  return savedSortFor('deck');
}
export function deckSortReversed(): boolean {
  return savedSortReversedFor('deck');
}
export function prismSort(): PrismSort {
  return savedPrismSort();
}
export function prismSortReversed(): boolean {
  return savedPrismSortReversed();
}
// Are the header bars between groups turned on? (Switched in Settings.)
export function sortHeadersOn(): boolean {
  return savedSortHeaders();
}

// Choose a view for this window's size, or a sort. It takes effect at once;
// if the account can't be reached the choice is kept on this device and
// sent the next time the app syncs (so a failure is nothing to tell anyone).
export function setBinderViewMode(mode: BinderViewMode): void {
  changeSettings(onPhoneSize() ? { phoneView: mode } : { wideView: mode }).catch(() => { /* kept on this device */ });
}
// Choose a sort. Choosing the one already in use, if it can be reversed,
// flips it the other way round (price highest first, then lowest first...);
// choosing a different one starts it in its usual direction.
export function chooseBinderSort(sort: BinderSort): void {
  chooseSort('binder', sort);
}
export function chooseListSort(sort: BinderSort): void {
  chooseSort('list', sort);
}
export function chooseDeckSort(sort: BinderSort): void {
  chooseSort('deck', sort);
}
function chooseSort(area: SortArea, sort: BinderSort): void {
  const flip = sort === savedSortFor(area) && canReverse(sort);
  const reversed = !savedSortReversedFor(area);
  const changes = {
    binder: flip ? { binderSortReversed: reversed } : { binderSort: sort, binderSortReversed: false },
    list: flip ? { listSortReversed: reversed } : { listSort: sort, listSortReversed: false },
    deck: flip ? { deckSortReversed: reversed } : { deckSort: sort, deckSortReversed: false },
  }[area];
  changeSettings(changes).catch(() => { /* kept on this device */ });
}
// The "then by" sort of binders, card lists and decks as saved text ("price", "price:r" or "none"; turn it into
// a sort with parseThen). It puts cards the main sort can't tell apart in order; "none" keeps them in name order.
export function binderThen(): string {
  return savedThenFor('binder');
}
export function listThen(): string {
  return savedThenFor('list');
}
export function deckThen(): string {
  return savedThenFor('deck');
}
// Choose a "then by" sort. Choosing the one already in use, if it can be reversed, flips it the
// other way round; "none" clears it; a different one starts in its usual direction.
export function chooseBinderThen(sort: ThenSort): void {
  chooseThen('binder', sort);
}
export function chooseListThen(sort: ThenSort): void {
  chooseThen('list', sort);
}
export function chooseDeckThen(sort: ThenSort): void {
  chooseThen('deck', sort);
}
function chooseThen(area: SortArea, sort: ThenSort): void {
  const now = parseThen(savedThenFor(area));
  const text = sort === now.sort && canReverseThen(sort) ? thenText(sort, !now.reversed) : thenText(sort, false);
  const changes = { binder: { binderThen: text }, list: { listThen: text }, deck: { deckThen: text } }[area];
  changeSettings(changes).catch(() => { /* kept on this device */ });
}
// The same for PRISM's Cards tab
export function choosePrismSort(sort: PrismSort): void {
  const flip = sort === savedPrismSort() && canReversePrism(sort);
  changeSettings(flip ? { prismSortReversed: !savedPrismSortReversed() } : { prismSort: sort, prismSortReversed: false })
    .catch(() => { /* kept on this device */ });
}

/* ---------------------------------------------------------------------
   HOW MANY CARDS ACROSS THE GRID
   The grid shows this many cards side by side, whatever the window's width
   (the pictures stretch or shrink to fit). A phone-sized window can show
   1 to 6 across, a wide one 2 to 12. Each size of window remembers its own
   number. The pinch (on a touch screen), the − and + buttons (on the
   website) and Settings all change this same number.
   They are settings like the others, so they are saved with the account and
   follow you to your other devices (see settings.ts).
   --------------------------------------------------------------------- */
// The smallest and largest number across for this window's size
export function acrossRange(): { min: number; max: number } {
  const { min, max } = ACROSS_RANGE[onPhoneSize() ? 'phone' : 'wide'];
  return { min, max };
}

// A number held inside that range (a whole number)
export function clampAcross(value: number): number {
  const { min, max } = acrossRange();
  return Math.min(max, Math.max(min, Math.round(value)));
}

// How many cards across for a size of window (the usual number if nothing valid was saved)
export function cardsAcrossFor(size: 'phone' | 'wide'): number {
  return cleanAcross(size, storageGet(ACROSS_KEYS[size]));
}
// ...and for the window as it is now
export function cardsAcross(): number {
  return cardsAcrossFor(onPhoneSize() ? 'phone' : 'wide');
}

// Choose how many across for a size of window (held inside its range). Tells everything showing a grid.
export function setCardsAcrossFor(size: 'phone' | 'wide', count: number): void {
  const { min, max } = ACROSS_RANGE[size];
  const next = Math.min(max, Math.max(min, Math.round(count)));
  if (next === cardsAcrossFor(size)) return;
  // Saved like any setting: on this device at once, and with the account when signed in
  changeSettings(size === 'phone' ? { phoneAcross: next } : { wideAcross: next }).catch(() => { /* kept on this device */ });
}
// ...for the window as it is now (the pinch and the zoom buttons)
export function setCardsAcross(count: number): void {
  setCardsAcrossFor(onPhoneSize() ? 'phone' : 'wide', count);
}

// The fewest and most across for a size of window (for the Settings steppers)
export function acrossRangeFor(size: 'phone' | 'wide'): { min: number; max: number } {
  const { min, max } = ACROSS_RANGE[size];
  return { min, max };
}

// Zoom in (direction 1: bigger pictures, so one fewer across) or out (-1: one more across)
export function zoomBinderGrid(direction: 1 | -1): void {
  setCardsAcross(cardsAcross() - direction);
}

// Ask to be told when the number across changes (used with useSyncExternalStore). It is one of the
// settings, so this is the same as asking about any setting.
export const onCardsAcrossChange = onSettingsChange;

// Ask to be told when either choice changes. Returns the function that
// stops listening. (Used with React's useSyncExternalStore.)
export const onBinderViewChange = onSettingsChange;
