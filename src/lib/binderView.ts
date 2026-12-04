/* =====================================================================
   HOW A BINDER IS SHOWN (List, Grid or Binder) AND HOW IT IS SORTED
   An opened binder can be looked at three ways: a list, a grid of card
   pictures, or its pages of pockets (see binderViewTypes.ts). The choice
   is remembered separately for a narrow window (a phone) and a wide one
   (a computer or tablet), and starts as the Binder view. The sort of
   the list and grid (see binderSort.ts) is one choice for both. Binders, card
   lists, decks and PRISM's Cards tab each remember their own sort.
   The Grid view can also be zoomed in and out on the website (how big
   each card picture is). That's remembered on this device only.
   These aren't on the Settings page: tapping the switch inside a binder
   changes them. But they ARE settings underneath, so they're saved with
   the account (or Google Drive) and follow you to your other devices
   (see settings.ts).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { changeSettings, onSettingsChange, savedBinderView, savedListView, savedPrismSort, savedPrismSortReversed, savedSortFor, savedSortReversedFor, savedSortHeaders, type SortArea } from './settings';
import { storageGet, storageSet } from './storage';
import { currentSizeClass } from './pageLayout';
import type { BinderViewMode, ListViewMode } from './binderViewTypes';
import { canReverse, canReversePrism, type BinderSort, type PrismSort } from './binderSort';

// The view for this window's size (narrow or wide). The Binder view (pages of pockets) is
// HIDDEN: nobody can pick it any more, and a binder that was left on it (or never
// chose, which used to start on it) opens as a Grid instead. The cards keep their saved
// places in the binder underneath, so nothing is lost.
export function binderViewMode(): BinderViewMode {
  const saved = savedBinderView(currentSizeClass() === 'phone');
  return saved === 'binder' ? 'grid' : saved;
}

// The view for an opened card LIST (a list or a grid), for this window's
// size. Chosen separately from the binders' view.
export function listViewMode(): ListViewMode {
  return savedListView(currentSizeClass() === 'phone');
}
export function setListViewMode(mode: BinderViewMode): void {
  if (mode === 'binder') return;   // a list has no pockets, so no Binder view
  changeSettings(currentSizeClass() === 'phone' ? { phoneListView: mode } : { wideListView: mode }).catch(() => { /* kept on this device */ });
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
  changeSettings(currentSizeClass() === 'phone' ? { phoneView: mode } : { wideView: mode }).catch(() => { /* kept on this device */ });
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
// The same for PRISM's Cards tab
export function choosePrismSort(sort: PrismSort): void {
  const flip = sort === savedPrismSort() && canReversePrism(sort);
  changeSettings(flip ? { prismSortReversed: !savedPrismSortReversed() } : { prismSort: sort, prismSortReversed: false })
    .catch(() => { /* kept on this device */ });
}

/* ---------------------------------------------------------------------
   THE GRID'S ZOOM
   How wide each card picture is at least, in points, at each zoom step
   (as many pictures fit across as the room allows). The step is kept on
   this device.
   --------------------------------------------------------------------- */
export const GRID_ZOOM_WIDTHS = [64, 80, 100, 130, 170, 220, 300];
const DEFAULT_GRID_ZOOM = 2;
const GRID_ZOOM_KEY = 'binderGridZoom';
const zoomListeners = new Set<() => void>();

// The zoom step now (the middle-ish default if nothing valid was saved)
export function binderGridZoom(): number {
  const text = storageGet(GRID_ZOOM_KEY);
  const saved = text === null ? NaN : Number(text);   // nothing saved yet: not a number, so the default
  return Number.isInteger(saved) && saved >= 0 && saved < GRID_ZOOM_WIDTHS.length ? saved : DEFAULT_GRID_ZOOM;
}

// Zoom in (one step bigger pictures) or out (one step smaller), and stop at the ends
export function zoomBinderGrid(direction: 1 | -1): void {
  const next = Math.min(GRID_ZOOM_WIDTHS.length - 1, Math.max(0, binderGridZoom() + direction));
  storageSet(GRID_ZOOM_KEY, String(next));
  zoomListeners.forEach((listener) => listener());
}

// Jump straight to a zoom step (used by the pinch), and stop at the ends
export function setBinderGridZoom(step: number): void {
  const next = Math.min(GRID_ZOOM_WIDTHS.length - 1, Math.max(0, Math.round(step)));
  if (next === binderGridZoom()) return;
  storageSet(GRID_ZOOM_KEY, String(next));
  zoomListeners.forEach((listener) => listener());
}

// The zoom step whose picture width is closest (in proportion) to this width
export function zoomStepForWidth(width: number): number {
  let best = 0;
  GRID_ZOOM_WIDTHS.forEach((w, step) => {
    if (Math.abs(Math.log(w / width)) < Math.abs(Math.log(GRID_ZOOM_WIDTHS[best] / width))) best = step;
  });
  return best;
}

// Ask to be told when the zoom changes (used with useSyncExternalStore)
export function onGridZoomChange(listener: () => void): () => void {
  zoomListeners.add(listener);
  return () => { zoomListeners.delete(listener); };
}

// Ask to be told when either choice changes. Returns the function that
// stops listening. (Used with React's useSyncExternalStore.)
export const onBinderViewChange = onSettingsChange;
