/* =====================================================================
   THE SHELF: YOUR BINDERS (/binders)
   From top to bottom: the search bar (every card in every binder),
   "Saved on this device only" (when it is), the red "+" button
   (it opens the New binder window: name, cover symbol and color, or
   upload a .CSV), then the binders themselves: a closed binder for each,
   side by side, as many across as the screen has room for (more rows as
   more are made), with its card count under it, then a dot, the price store's icon and
   what its cards are worth. Then a message line.
   Touching the binders:
   - tap a binder to open it
   - the Sort button (under the search bar) puts the binders in order: name (the
     start), newest, most valuable, most cards, cover colour or cover symbol
     (see shelfSort.ts). They can't be dragged to a new spot any more.
   - the Select button (next to Sort), or press and HOLD a binder with a finger, or Ctrl+click it with a
     mouse, starts PICKING: every binder shows a circle, a picked one a frame and a tick (the phone gives a little
     buzz when held). A tap then picks more. A floating bar at the top has Edit and Share (only with one picked),
     Copy, Reset and Delete, then Done (the same bar as the Lists and Decks pages); a "Select all" link is under
     the count. The red "+" hides while picking. Esc, or Done, drops the picks.
   - pull the shelf DOWN to load the binders again (from Google Drive,
     when signed in)
   With no binders yet, the shelf says so and offers to make the first.
   This file also does the work behind the shelf: loading the binders
   from Google Drive, and making, uploading, editing, moving and deleting
   them. Each change shows on the shelf straight away, then is saved to
   Drive (when signed in).
   Someone who hasn't signed in or chosen "on this device only" yet sees
   a short welcome with both choices instead of the shelf.
   ===================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { HOLD_TO_PICK_MS, SHELF_MAX_WIDTH, SHELF_PADDING, shelfSizes } from '@/lib/shelfLayout';
import { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import SymbolText from '@/components/SymbolText';
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text,
  View,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useAccount } from '@/hooks/useAccount';
import { useSyncStatus } from '@/hooks/useSyncStatus';
import AccountNotLoaded from '@/components/AccountNotLoaded';
import { emptyPageKind } from '@/lib/syncStatus';
import { useSettings } from '@/hooks/useSettings';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import RoundAddButton, { ADD_BUTTON_ROOM } from '@/components/RoundAddButton';
import { STORE_ICONS } from '@/components/settings/PriceStorePicker';
import { formatPrice } from '@/lib/prices';
import { priceChangeOf } from '@/lib/priceChange';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { useColors } from '@/hooks/useTheme';
import { useShortcutKeys, useShowKeyHints } from '@/hooks/useShortcutKeys';
import { usePointerKind } from '@/hooks/usePointerKind';
import { useCtrlSelect } from '@/hooks/useCtrlSelect';
import { useShelfPicking } from '@/hooks/useShelfPicking';
import ShortcutsDialog, { type Shortcut } from '@/components/ShortcutsDialog';
import NewBinderDialog, { type UploadedBinder } from '@/components/binders/NewBinderDialog';
import BinderSearch from '@/components/binders/BinderSearch';
import ClosedBinder from '@/components/binders/ClosedBinder';
import SyncNoticeBanner from '@/components/binders/SyncNoticeBanner';
import { BinderPropertiesDialog, DeleteBinderDialog, type BinderChanges } from '@/components/binders/BinderWindows';
import ShelfSelectionBar from '@/components/binders/ShelfSelectionBar';
import ShareDialog from '@/components/share/ShareDialog';
import ShareBadge from '@/components/share/ShareBadge';
import { useShares } from '@/hooks/useShares';
import { sharedSince, sharesVersion } from '@/lib/shares';
import { cardsInBinders, resetBinders } from '@/lib/resetValue';
import { ShelfSortBar, isOwnOrder, useShelfSort } from '@/components/ShelfSort';
import { sortShelf } from '@/lib/shelfSort';
import { markOpened, stampsFor } from '@/lib/shelfStamps';
import Button from '@/components/Button';
import {
  binderCardCount, cardCount, cardCountText, forgetBinder, freeBinderName, pagesFor,
  type BinderCards, hasBinderCopy, loadBinder, loadBinderList, saveBinder, saveBinderList, setLocalMode,
  type Binder,
} from '@/lib/binderStorage';
import {
  DriveError, createBinderFile, syncBinder,
  trashBinderFile, updateBinderDetails,
} from '@/lib/googleDrive';
import { reconcileWithDrive } from '@/lib/driveSync';
import { hapticTap } from '@/lib/haptics';
import { askYesNo, showMessage } from '@/lib/dialogs';
import { binderFromFile } from '@/lib/binderStorage';
import { binderFromCsv } from '@/lib/binderCsv';
import { cardsForCollection, placeInBinder } from '@/lib/collectionImport';
import { readImportSource, summaryText } from '@/lib/deckImportRun';
import { RADIUS } from '@/theme/colors';

// The five small boxes along the TOP of the screen (over the search box) that a binder picked up
// with a finger can be dropped on: Edit, Copy, Reset value (every card's added price
// becomes today's price), Delete, and Select multiple (starts picking several binders)
type Zone = 'edit' | 'copy' | 'reset' | 'delete' | 'select';
const ZONES: { zone: Zone; label: string; icon: 'create-outline' | 'copy-outline' | 'refresh-outline' | 'trash-outline' | 'checkmark-circle-outline' }[] = [
  { zone: 'edit', label: 'Edit', icon: 'create-outline' },
  { zone: 'copy', label: 'Copy', icon: 'copy-outline' },
  { zone: 'reset', label: 'Reset value', icon: 'refresh-outline' },
  { zone: 'delete', label: 'Delete', icon: 'trash-outline' },
  { zone: 'select', label: 'Select multiple', icon: 'checkmark-circle-outline' },
];

// While a binder is held near the top or bottom edge of the shelf, the shelf scrolls by itself:
// within EDGE points of the edge, faster the nearer it is (up to MAX_SCROLL points a frame)
const EDGE = 90;
const MAX_SCROLL = 16;

// A finger rested on a binder for HOLD_TO_PICK_MS picks it (moving sooner scrolls the shelf).
// A mouse has to move this far (points) to start the old drag.
const LIFT_DISTANCE = 8;

// The keys listed in this screen's Keyboard shortcuts window (computers only)
const shelfShortcuts: Shortcut[] = [
  { keys: 'Arrow keys', does: 'Move between the binders' },
  { keys: 'Space', does: 'Pick or un-pick the binder you are on' },
  { keys: 'Shift + Arrow keys', does: 'Pick the binders you move over' },
  { keys: 'Ctrl + A', does: 'Pick every binder' },
  { keys: 'Enter', does: 'Open the binder you are on (it does nothing while some binders are picked)' },
  { keys: 'C', does: 'Copy the picked binders (or the one you are on)' },
  { keys: 'Delete', does: 'Delete the picked binders (or the one you are on), after asking' },
  { keys: 'Esc', does: 'Drop the picks' },
  { keys: 'N', does: 'Make a new binder (with cover choices)' },
  { keys: '?', does: 'Show this list' },
];

export default function ShelfScreen() {
  const colors = useColors();
  // Show the keyboard shortcuts button? (Computers only: see useShortcutKeys)
  const showKeyHints = useShowKeyHints();
  const { signedIn, localMode } = useAccount();
  // The width beside the side menu (the whole window on a phone)
  const width = useContentWidth();
  // A message another screen sent (like "Your binder was deleted")
  const params = useLocalSearchParams<{ message?: string }>();

  // The binders on the shelf, in order (this device's list to start,
  // then the list from Google Drive once it has loaded)
  const [binders, setBinders] = useState<Binder[]>(loadBinderList);
  // A number that goes up to redraw the card counts after cards change
  const [cardsChanged, setCardsChanged] = useState(0);
  // The line above the shelf (only when the binders are kept on this
  // device; signed in, nothing is shown), and the message under the
  // shelf (red if an error)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>({ text: params.message ?? '' });
  // While a new binder is being made: the red "+" button is greyed out
  const [adding, setAdding] = useState(false);
  // While the list is being pulled down to load again
  const [refreshing, setRefreshing] = useState(false);
  // Which window is open: New binder, Binder properties or Delete
  // (with the binder's id), or Keyboard shortcuts
  const [newOpen, setNewOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // The binder whose Share window is open, and which binders are shared (they get a badge)
  const [sharingId, setSharingId] = useState<string | null>(null);
  const isShared = useShares('binder');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Binders picked (their ids, in the order picked): the Select button then a tap on each, a held binder,
  // or Ctrl-click on a computer. While picking, a tap picks or un-picks instead of opening, and
  // a floating bar at the top has Edit, Copy, Share, Reset and Delete.
  const [selected, setSelected] = useState<string[]>([]);
  // How tall the search box is (measured), for the floating bar to cover
  const [coverH, setCoverH] = useState(120);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  // Picking mode: on while anything is picked, or after the Select button is tapped (see hooks/useShelfPicking.ts)
  const { picking, toggle: toggleSelectMode, stop: stopPicking } = useShelfPicking(selected, setSelected);
  // The binder the keyboard is on (its id), drawn with an outline: the arrow
  // keys move it, Space picks it. null until a key has been pressed.
  const [cursor, setCursor] = useState<string | null>(null);
  // A handle on the shelf's list, so the keyboard can scroll to a binder
  const listRef = useRef<FlatList<Binder>>(null);
  // Ctrl let go: if binders were picked, ask what to do with them. Esc
  // drops the picks. (Computers only: see hooks/useCtrlSelect.)
  const { ctrlHeld } = useCtrlSelect(
    () => { /* the floating bar stays up with the picks */ },
    () => stopPicking(),
  );
  // Mouse or finger? (They drag binders differently: see BinderTile.)
  const withMouse = usePointerKind() === 'mouse';
  // The binder being moved: its id, its spot on the shelf when the drag
  // started, how far the finger (or mouse) has moved across and down
  // (points), where it is on the screen, and whether the binder has been
  // picked up yet (a finger resting on it hasn't moved yet). Kept in a
  // "ref" too, for the code that runs when it's let go.
  type Drag = { id: string; from: number; dx: number; dy: number; absX: number; absY: number; lifted: boolean };
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  // On the website, a finger that moves after resting would make the browser
  // start scrolling (and cancel the drag). So while a binder is held with a
  // finger, tell the browser not to scroll for the rest of that touch.
  const holding = drag?.lifted === true && !withMouse;
  useEffect(() => {
    if (Platform.OS !== 'web' || !holding) return;
    const stopScrolling = (event: Event) => { if (event.cancelable) event.preventDefault(); };
    window.addEventListener('touchmove', stopScrolling, { passive: false });
    return () => window.removeEventListener('touchmove', stopScrolling);
  }, [holding]);
  // While a binder is held up, scroll the shelf by itself when it is near the top or bottom edge
  // (never while it's over one of the boxes along the top)
  const lifted = drag?.lifted === true;
  useEffect(() => {
    if (!lifted) return;
    const timer = setInterval(() => {
      const d = dragRef.current;
      if (!d || !d.lifted || zoneAt(d)) return;
      const y = d.absY - screenAt.current.y;
      // The top edge is just under the boxes (a mouse has none: the top of the screen); the bottom edge is the screen's bottom
      const top = withMouse ? 0 : barBottom.current;
      const bottom = screenHeight.current;
      let speed = 0;
      if (y <= top) return;
      if (y < top + EDGE) speed = -MAX_SCROLL * Math.min(1, (top + EDGE - y) / EDGE);
      else if (bottom > 0 && y > bottom - EDGE) speed = MAX_SCROLL * Math.min(1, (y - (bottom - EDGE)) / EDGE);
      if (speed === 0) return;
      const to = Math.max(0, scrollY.current + speed);
      if (to === scrollY.current) return;
      scrollY.current = to;
      listRef.current?.scrollToOffset({ offset: to, animated: false });
      setDrag((now) => (now ? { ...now } : now));   // redraw, so the binders shift to the new landing spot
    }, 16);
    return () => clearInterval(timer);
  }, [lifted]);   // eslint-disable-line react-hooks/exhaustive-deps

  // One binder's height on the shelf, with its caption (measured as
  // they're drawn), when the last drag ended,
  // and where the screen sits on the device's screen
  // (measured when a drag starts, for the floating binder)
  const tileHeight = useRef(0);
  // Where the Edit / Copy / Delete boxes are along the top while a binder
  // is picked up with a finger: the bar's top, and each box's place in it
  const barTop = useRef(0);
  const barBottom = useRef(0);   // where the boxes end, from the top of the screen
  const zoneBoxes = useRef<Partial<Record<Zone, { x: number; y: number; w: number; h: number }>>>({});
  const dragEnded = useRef(0);
  // How far the shelf is scrolled, and how far it was when the drag began (the shelf scrolls by itself
  // while a binder is held near its edge, and the spot the binder would land in follows it)
  const scrollY = useRef(0);
  const scrollAtStart = useRef(0);
  const screenHeight = useRef(0);
  const screenRef = useRef<ComponentRef<typeof View>>(null);
  const screenAt = useRef({ x: 0, y: 0 });
  // What the binders depend on besides the list (see the list's "extraData")
  const tileExtras = useMemo(() => ({ drag, withMouse, selected, cursor, picking }), [drag, withMouse, selected, cursor, picking]);

  const { announce } = useAnnouncer();
  // Set once loading from Drive has started, so it only runs once (React
  // runs start-up code twice while working locally, to check for mistakes)
  const loadStarted = useRef(false);

  // The card count of every binder, from this device's copy
  const counts = Object.fromEntries(binders.map((b) => [b.id, binderCardCount(b.id)]));

  // What each binder's cards are worth at the store chosen in Settings. All the binders' cards go into ONE
  // price lookup (each card's key starts with its binder's id, so none can be mixed up), then each binder's
  // cards are added up. A binder's worth stays missing until the prices have arrived.
  const { priceStore } = useSettings();
  const priceEntries = useMemo(() => binders.flatMap((b) =>
    Object.entries(loadBinder(b.id)).map(([key, card]) => ({ key: `${b.id}|${key}`, card }))),
  [binders, cardsChanged]);   // eslint-disable-line react-hooks/exhaustive-deps
  const shelfPrices = useBinderPrices(priceEntries);
  // The money number for each binder (for the Value sort), and the same written out for the caption under it.
  // Both are missing until the prices have arrived.
  const worthNumbers = useMemo(() => {
    const sums: Record<string, number> = {};
    if (shelfPrices.total === null) return sums;
    // An empty one is worth nothing. One whose cards are all still on their way has no value yet.
    for (const b of binders) if (binderCardCount(b.id) === 0) sums[b.id] = 0;
    for (const { key } of priceEntries) {
      if (!shelfPrices.byKey.has(key)) continue;
      const id = key.slice(0, key.indexOf('|'));
      sums[id] = (sums[id] ?? 0) + (shelfPrices.byKey.get(key) ?? 0);
    }
    for (const id of Object.keys(sums)) sums[id] = Math.round(sums[id] * 100) / 100;
    return sums;
  }, [priceEntries, shelfPrices, binders]);
  const worths = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [id, sum] of Object.entries(worthNumbers)) out[id] = formatPrice(sum, shelfPrices.currency);
    return out;
  }, [worthNumbers, shelfPrices.currency]);
  // How far each binder's cards have moved in price since they were added, in percent, for the "Gainers /
  // Losers" sort: what its cards (every copy) are worth now against what they cost when added. Only
  // cards with both prices in the same money count. A binder with none of those has no change to go by.
  const changes = useMemo(() => {
    const now: Record<string, number> = {};
    const then: Record<string, number> = {};
    for (const { key, card } of priceEntries) {
      const price = shelfPrices.eachByKey.get(key);
      const change = priceChangeOf(card.extra, price, shelfPrices.currency, shelfPrices.slot);
      if (!change || change.percent === null || typeof price !== 'number') continue;
      const id = key.slice(0, key.indexOf('|'));
      now[id] = (now[id] ?? 0) + price * cardCount(card);
      then[id] = (then[id] ?? 0) + change.added * cardCount(card);
    }
    const out: Record<string, number> = {};
    for (const id of Object.keys(then)) if (then[id] > 0) out[id] = ((now[id] - then[id]) / then[id]) * 100;
    return out;
  }, [priceEntries, shelfPrices]);

  // With nothing on the shelf: is it really empty, or is the account still
  // on its way (or out of reach)? When a sync starts or ends, read the shelf
  // again, since it may have brought binders down
  const sync = useSyncStatus();
  const nothingKind = emptyPageKind(sync);
  useEffect(() => {
    if (binders.length > 0 || sync.running) return;
    setBinders(loadBinderList());
    setCardsChanged((n) => n + 1);
  }, [sync.running, sync.loaded]);

  // The binders in the order chosen with the Sort button. In "My own order" (the
  // start) this is the saved order itself, and binders can be moved by hand;
  // with any other sort they can't be (the order isn't theirs to change).
  const { saved: sortSaved } = useShelfSort('binders');
  const ownOrder = isOwnOrder('binders', sortSaved);
  const shown = useMemo(() => {
    const stamps = stampsFor(binders.map((b) => b.id));
    return sortShelf('binders', binders.map((b) => ({
      ...b, cards: binderCardCount(b.id), used: stamps[b.id].used, made: stamps[b.id].made, change: changes[b.id],
      value: worthNumbers[b.id], symbol: b.color, shared: sharedSince('binder', b.id),
    })), sortSaved);
  }, [binders, sortSaved, cardsChanged, changes, worthNumbers, sharesVersion()]);

  // The shelf's layout: each binder's size, the gaps, and how many fit
  // across (at least one). The whole grid is centered, and its width
  // is exactly that many binders and the gaps between them.
  const { tile, gapX, gapY } = shelfSizes(width);
  const shelfWidth = Math.min(width, SHELF_MAX_WIDTH) - 2 * SHELF_PADDING;
  const columns = Math.max(1, Math.floor((shelfWidth + gapX) / (tile + gapX)));
  const gridWidth = columns * tile + (columns - 1) * gapX;

  // Show the shelf with a new list of binders, and keep the list on this
  // device too.
  function showBinders(list: Binder[]) {
    saveBinderList(list);
    setBinders(list);
  }

  // Coming back to the shelf (from a binder, or another tab): the cards
  // may have changed, so read the list and counts again
  useFocusEffect(useCallback(() => {
    setBinders(loadBinderList());
    setCardsChanged((n) => n + 1);
  }, []));

  // Something went wrong talking to Google Drive. If the sign-in ran out,
  // go to the Home screen to sign in again; otherwise say what happened
  // under the shelf.
  function problem(err: unknown, what: string) {
    if (err instanceof DriveError && err.signedOut) {
      router.navigate({ pathname: '/', params: { message: err.message } });
      return;
    }
    setMessage({ text: `${what} ${(err as Error).message}`, error: true });
  }

  /* ----- Loading the binders from Google Drive ----- */

  // Compare this device with Google Drive (see lib/driveSync.ts): if they
  // match, any waiting changes are sent to Drive; if they differ (a
  // binder added on the website, say), a window asks which way to sync.
  // Nothing on this device is removed unless the person chooses "Drive to
  // phone". Then show the shelf as it now stands. "fromUser" is true when
  // pulling the shelf down, which asks again after a "Not now".
  async function loadFromDrive(fromUser = false) {
    await reconcileWithDrive({ fromUser });
    setBinders(loadBinderList());
    setCardsChanged((n) => n + 1);
  }

  // Signed in: the binders this device knows about show straight away,
  // then the shelf is refreshed from Google Drive (once).
  useEffect(() => {
    if (!signedIn || loadStarted.current) return;
    loadStarted.current = true;
    if (!params.message) setMessage({ text: 'Loading your binders…' });
    loadFromDrive()
      .then(() => { if (!params.message) setMessage({ text: '' }); })
      .catch((err) => problem(err, 'Couldn\'t load your binders.'));
  }, [signedIn]);

  // Pulling the list down: load again (from Drive when signed in;
  // otherwise just this device's list), then hide the spinner
  async function refresh() {
    setRefreshing(true);
    try {
      if (signedIn) await loadFromDrive(true);
      else { setBinders(loadBinderList()); setCardsChanged((n) => n + 1); }
      setMessage({ text: '' });
    } catch (err) {
      problem(err, 'Couldn\'t load your binders.');
    }
    setRefreshing(false);
  }

  /* ----- Making a binder (the add box, the New binder window, or Upload file) ----- */

  // Make a new binder at the end of the shelf, in Google Drive (or on
  // this device, when used locally), with these cards (often none).
  async function addBinder(wanted: Omit<Binder, 'id' | 'pages'>, cards: BinderCards = {}, doneMessage = '') {
    // (The "pages" number is only for older apps and .csv files: see pagesFor)
    const details = { ...wanted, pages: pagesFor(cards) };
    setAdding(true);
    setMessage({ text: cards && Object.keys(cards).length ? `Adding ${details.name}…` : 'Making a new binder…' });
    try {
      const list = loadBinderList();
      const file = await createBinderFile(details.name, cards, details.color, list.length, details.cover, details.pages);
      saveBinder(cards, file.id, { dirty: false });   // Drive already has these cards
      showBinders([...list, { id: file.id, ...details }]);
      setMessage({ text: doneMessage || `✓ Made ${details.name}.` });
      announce(`Made ${details.name}`);
    } catch (err) {
      problem(err, 'Couldn\'t make a new binder.');
    }
    setAdding(false);
  }

  // A binder file was uploaded: add it, and say how many cards it has
  // (and how many unreadable entries were skipped, if any).
  function addUploadedBinder({ name, color, cover, cards, skipped }: UploadedBinder) {
    const count = Object.keys(cards).length;
    addBinder({ name, color, cover }, cards,
      `✓ Added ${name} with ${cardCountText(count)}` +
      (skipped > 0 ? ` (${skipped} unreadable entr${skipped === 1 ? 'y' : 'ies'} skipped).` : '.'));
  }

  // "Import cards" in the New binder window: make the binder from a pasted
  // list or a file. A binder file from this app (or an older .json one, or a
  // ManaBox-style .csv with set codes) keeps its order and cover; any other
  // list of cards (text, or another site's .csv or .json) is added in order,
  // with the name, symbol and cover chosen in the window. Cards that
  // can't be found are skipped and listed. A list that can't be read leaves the
  // window open, with nothing made.
  async function importIntoNewBinder(name: string, color: string | null, cover: string, source: string, nameLayout?: 'front' | 'spine') {
    try {
      const text = source.trim();
      let uploaded: UploadedBinder | null = null;
      if (text.startsWith('{')) {
        try { uploaded = binderFromFile(JSON.parse(text)); } catch { /* another site's JSON: read below */ }
      } else if (/set ?code/i.test(text.split(/\r?\n/, 1)[0] ?? '')) {
        try { uploaded = await binderFromCsv(text, name); } catch { /* read below */ }
      }
      if (uploaded && Object.keys(uploaded.cards).length === 0) uploaded = null;   // not really a binder file
      if (uploaded) {
        setNewOpen(false);
        addUploadedBinder(uploaded);
        return;
      }
      const { cards: found, notFound } = await cardsForCollection(await readImportSource(text));
      const placed = placeInBinder({}, found);
      setNewOpen(false);
      const count = found.reduce((sum, card) => sum + (card.count ?? 1), 0);
      await addBinder({ name, color, cover, ...(nameLayout === 'spine' ? { nameLayout } : {}) }, placed, `✓ Added ${name} with ${count} ${count === 1 ? 'card' : 'cards'}.`);
      // Cards that couldn't be found are listed, just for information
      if (notFound.length > 0) showMessage('Import finished', summaryText({ copies: count, notFound }));
    } catch (err) {
      showMessage('Couldn\'t import that', (err as Error).message);
    }
  }

  /* ----- Moving a binder up or down the shelf ----- */

  // Move up / Move down: swap it with its neighbor
  async function moveBinder(id: string, by: -1 | 1) {
    const from = loadBinderList().findIndex((b) => b.id === id);
    await moveBinderTo(id, from + by);
  }

  // Move a binder to any spot (0 is the top): for Move up / Move down
  // above, and for dragging a binder with a mouse. Then every binder's
  // position (0, 1, 2, ...) is saved as a label on its Drive file, so the
  // order is the same on every device.
  async function moveBinderTo(id: string, to: number) {
    // Only in "My own order" (the other sorts aren't the order you set)
    if (!ownOrder) { announce('Choose My own order in the Sort button to move binders by hand'); return; }
    const list = loadBinderList();
    const from = list.findIndex((b) => b.id === id);
    if (from < 0 || to < 0 || to >= list.length || to === from) return;
    const [moving] = list.splice(from, 1);   // take it out...
    list.splice(to, 0, moving);              // ...and put it in its new spot
    showBinders(list);
    announce(`${moving.name} moved to spot ${to + 1} of ${list.length}`);
    if (localMode) return;
    setMessage({ text: 'Saving the new order…' });
    try {
      await Promise.all(list.map((b, index) => updateBinderDetails(b.id, { order: index })));
      setMessage({ text: '' });
    } catch (err) {
      problem(err, 'Couldn\'t save the new order.');
    }
  }

  /* ----- Binder properties: saving the changes ----- */

  async function saveChanges(id: string, { name, color, cover, nameLayout }: BinderChanges) {
    // Show the change straight away...
    const list = loadBinderList();
    const binder = list.find((b) => b.id === id);
    if (!binder) return;
    Object.assign(binder, { name, color, cover, nameLayout: nameLayout === 'spine' ? 'spine' : undefined });
    showBinders(list);

    // ...then save it (to Drive, renaming the file and setting its labels).
    setMessage({ text: localMode ? '' : 'Saving…' });
    try {
      await updateBinderDetails(id, { name, color, cover });
      setMessage({ text: '' });
    } catch (err) {
      problem(err, 'Couldn\'t save the changes.');
    }
  }

  /* ----- Deleting a binder ----- */

  // Move its file to the Drive trash (nothing to do there when used
  // locally), then take it off the shelf and off this device.
  async function deleteBinder(id: string) {
    const name = binders.find((b) => b.id === id)?.name ?? 'The binder';
    setMessage({ text: 'Deleting…' });
    try {
      await trashBinderFile(id);
      forgetBinder(id);
      setBinders(loadBinderList());
      setMessage({ text: `✓ Deleted ${name}.` });
      announce(`Deleted ${name}`);
    } catch (err) {
      problem(err, 'Couldn\'t delete the binder.');
    }
  }

  /* ----- Copying binders ----- */

  // Make a copy of each of these binders (in the order they sit on the
  // shelf). A copy has the same cover, color and cards, a name
  // with a number added, like "Black (1)", and goes at the end of the shelf.
  async function copyBinders(ids: string[]) {
    const originals = loadBinderList().filter((b) => ids.includes(b.id));
    if (originals.length === 0) return;
    const what = originals.length === 1 ? originals[0].name : `${originals.length} binders`;
    setAdding(true);
    setMessage({ text: `Copying ${what}…` });
    try {
      for (const original of originals) {
        // Its cards, from this device (or from Drive if this device
        // doesn't have them yet)
        const cards = hasBinderCopy(original.id) ? loadBinder(original.id) : await syncBinder(original.id);
        // The shelf as it is now, so each copy's number is free
        const list = loadBinderList();
        const name = freeBinderName(original.name);
        const pages = pagesFor(cards, original.pages);
        const file = await createBinderFile(name, cards, original.color, list.length, original.cover, pages);
        saveBinder(cards, file.id, { dirty: false });   // Drive already has these cards
        showBinders([...list, { id: file.id, name, color: original.color, cover: original.cover, pages, nameLayout: original.nameLayout }]);
      }
      setMessage({ text: `✓ Copied ${what}.` });
      announce(`Copied ${what}`);
    } catch (err) {
      problem(err, 'Couldn\'t copy the binders.');
    }
    setAdding(false);
  }

  /* ----- Deleting several binders at once ----- */

  // Ask first (nothing is deleted without a yes), then delete each one
  // the same way as deleting a single binder
  async function deleteBinders(ids: string[]) {
    const doomed = loadBinderList().filter((b) => ids.includes(b.id));
    if (doomed.length === 0) return;
    const names = doomed.map((b) => `"${b.name}"`).join(', ');
    const yes = await askYesNo(
      doomed.length === 1 ? 'Delete this binder?' : `Delete these ${doomed.length} binders?`,
      `${names} and ${doomed.length === 1 ? 'its' : 'their'} cards will be deleted. ` +
      'This can\'t be undone.',
      'Yes, delete',
      'No',
    );
    if (!yes) return;
    setMessage({ text: 'Deleting…' });
    try {
      for (const binder of doomed) {
        await trashBinderFile(binder.id);
        forgetBinder(binder.id);
        setBinders(loadBinderList());
      }
      const what = doomed.length === 1 ? doomed[0].name : `${doomed.length} binders`;
      setMessage({ text: `✓ Deleted ${what}.` });
      announce(`Deleted ${what}`);
    } catch (err) {
      setBinders(loadBinderList());
      problem(err, 'Couldn\'t delete the binders.');
    }
  }

  /* ----- Picking several binders (hold Ctrl and click, on a computer) ----- */

  // Ctrl-click: pick the binder, or take it off the picked ones again
  function toggleSelected(id: string) {
    setSelected((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  }

  /* ----- Reset value ----- */

  // Ask first (it can't be undone), then make every card's added price today's price
  async function resetValue(ids: string[]) {
    const chosen = loadBinderList().filter((b) => ids.includes(b.id));
    if (chosen.length === 0) return;
    const cards = cardsInBinders(chosen.map((b) => b.id));
    const what = chosen.length === 1 ? chosen[0].name : `${chosen.length} binders`;
    const yes = await askYesNo(
      `Reset the value of ${cards} ${cards === 1 ? 'card' : 'cards'} in ${what}?`,
      "Each card's added price becomes today's price, and the % changes start again from 0. This can't be undone.",
      'Yes, reset', 'No',
    );
    if (!yes) return;
    setAdding(true);
    setMessage({ text: `Resetting ${what}…` });
    try {
      const { reset, skipped } = await resetBinders(chosen.map((b) => b.id));
      setCardsChanged((n) => n + 1);
      const text = `✓ Reset the value of ${reset} ${reset === 1 ? 'card' : 'cards'} in ${what}${skipped > 0 ? ` (${skipped} had no price today and kept their old one)` : ''}.`;
      setMessage({ text });
      announce(text.replace('✓ ', ''));
    } catch (err) {
      problem(err, "Couldn't reset the value.");
    }
    setAdding(false);
  }

  /* ----- Picking several binders with the keyboard ----- */

  // Move the keyboard to another binder, "by" spots along the shelf (1 =
  // next, columns = one row down). The first press lands on the first
  // binder. With "pick" (Shift held), the binder left and the one arrived at
  // are both picked. The shelf scrolls to show it.
  function moveCursor(by: number, pick: boolean) {
    if (shown.length === 0) return;
    const here = cursor ? shown.findIndex((b) => b.id === cursor) : -1;
    let next = here < 0 ? 0 : here + by;
    // Off the end of the shelf: stay where we are
    if (next < 0 || next >= shown.length) next = Math.max(here, 0);
    const target = shown[next];
    setCursor(target.id);
    if (pick) {
      const ids = [here >= 0 ? shown[here].id : target.id, target.id];
      setSelected((now) => [...now, ...ids.filter((id, i) => !now.includes(id) && ids.indexOf(id) === i)]);
    }
    announce(`${target.name}, binder ${next + 1} of ${shown.length}${selected.includes(target.id) ? ', picked' : ''}`);
    try {
      listRef.current?.scrollToIndex({ index: Math.floor(next / columns), viewPosition: 0.5, animated: true });
    } catch { /* the shelf scrolls to it once it has measured the rows (see onScrollToIndexFailed) */ }
  }

  // Pick (or un-pick) the binder the keyboard is on
  function toggleCursor() {
    if (!cursor) return;
    toggleSelected(cursor);
    const name = binders.find((b) => b.id === cursor)?.name ?? 'Binder';
    announce(`${name} ${selected.includes(cursor) ? 'un-picked' : 'picked'}`);
  }

  // Pick every binder
  function pickAll() {
    setSelected(binders.map((b) => b.id));
    announce(`All ${binders.length} binders picked`);
  }

  // The binders a key like Copy or Delete is about: the picked ones, or if
  // none are picked, the one the keyboard is on
  function targetIds(): string[] {
    if (selected.length > 0) return selected;
    return cursor && binders.some((b) => b.id === cursor) ? [cursor] : [];
  }

  /* ----- Keys on a computer: arrows, Space, Shift, Ctrl+A, Enter, C, Delete, N, ? ----- */

  useShortcutKeys((event) => {
    // Ctrl (or Cmd) + A picks everything; every other Ctrl key belongs to the browser
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'a' && binders.length > 0) { event.preventDefault(); pickAll(); }
      return;
    }
    // Space and Enter on a focused button already press it (the browser does
    // that), so they're left to it. The arrow keys take the focus off it first.
    const onAButton = Boolean((event.target as HTMLElement).closest?.('button, [role="button"], a'));
    const arrows: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };

    if (event.key in arrows) {
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.();
      moveCursor(arrows[event.key], event.shiftKey);
    } else if (event.key === ' ' && !onAButton && cursor) {
      event.preventDefault();
      toggleCursor();
    } else if (event.key === 'Enter' && !onAButton) {
      if (picking) { event.preventDefault(); }
      else if (cursor) { event.preventDefault(); openBinder(cursor); }
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      const ids = targetIds();
      if (ids.length > 0) { event.preventDefault(); setSelected([]); deleteBinders(ids); }
    } else if (event.key.toLowerCase() === 'c') {
      const ids = targetIds();
      if (ids.length > 0) { event.preventDefault(); setSelected([]); copyBinders(ids); }
    } else if (event.key === '?') {
      event.preventDefault();
      setShortcutsOpen(true);
    } else if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      setNewOpen(true);
    }
  }, { allowCtrl: true });

  // Was the last touch a hold that picked a binder? (used further down). It is set up HERE because every "use..."
  // line must come before the early exit below: React needs the same ones to run every time the screen draws.
  const pickedByHold = useRef(false);

  // Not signed in and not using the app on this device: a short welcome
  // with the two ways to start, instead of the shelf
  if (!signedIn && !localMode) {
    return (
      <View style={[styles.welcome, { backgroundColor: colors.bg }]}>
        <Ionicons name="library-outline" size={64} color={colors.muted} />
        <Text style={[styles.welcomeTitle, { color: colors.text }]} accessibilityRole="header">Your shelf of binders</Text>
        <Text style={[styles.welcomeText, { color: colors.muted }]}>
          {params.message ? `${params.message}\n\n` : ''}
          Keep your binders on this device, or log in on the Home tab to keep them in your account too.
        </Text>
        <Button label="Use on this device only" icon="phone-portrait-outline" onPress={() => setLocalMode(true)} />
        <Button label="Log in on Home" kind="secondary" onPress={() => router.navigate('/')} />
      </View>
    );
  }

  /* ----- Moving a binder by dragging it ----- */

  // Where a spot on the shelf is (its top left corner), counting from
  // the first binder's: spots fill each row left to right, then the next row
  function spotAt(index: number) {
    return {
      x: (index % columns) * (tile + gapX),
      y: Math.floor(index / columns) * (tileHeight.current + gapY),
    };
  }

  // The spot a dragged binder would land in: the spot nearest to where
  // it has been dragged, kept within the shelf
  function dropSpot(d: Drag): number {
    const start = spotAt(d.from);
    const stepY = tileHeight.current + gapY;
    const column = Math.min(columns - 1, Math.max(0, Math.round((start.x + d.dx) / (tile + gapX))));
    const row = Math.max(0, Math.round((start.y + d.dy + (scrollY.current - scrollAtStart.current)) / (stepY || 1)));
    return Math.min(binders.length - 1, row * columns + column);
  }

  // How far each binder is drawn from its own spot while one is being
  // dragged: the binders between its old and new spots move along one
  // spot to make room, and the dragged one's faded copy shows where it
  // will land
  function shiftFor(index: number): { x: number; y: number } {
    // Nothing shifts while the binder is over Edit, Copy or Delete
    if (!ownOrder || !drag?.lifted || zoneAt(drag)) return { x: 0, y: 0 };
    const to = dropSpot(drag);
    let newIndex = index;
    if (index === drag.from) newIndex = to;
    else if (drag.from < to && index > drag.from && index <= to) newIndex = index - 1;
    else if (to < drag.from && index >= to && index < drag.from) newIndex = index + 1;
    const from = spotAt(index);
    const goTo = spotAt(newIndex);
    return { x: goTo.x - from.x, y: goTo.y - from.y };
  }

  // A finger has rested on a binder (or the mouse has started moving
  // with the button held down): get ready to move it. A finger picks the
  // binder up straight away (with a small buzz), and the Edit, Copy and
  // Delete boxes appear along the top. A mouse picks it up once it moves.
  // THE BINDERS CAN'T BE MOVED BY HAND ANY MORE (the shelf is ordered by the Sort button). So holding a finger on a
  // binder just PICKS it (a frame and a tick, with a small buzz), and the bar at the top appears: Edit (greyed when
  // several are picked), Copy, Reset value, Delete and a cross. Holding the mouse button does the same (see
  // holdPick below), as does Ctrl+click. Holding another binder picks that one too.
  function startDrag(id: string, _from: number, _absX: number, _absY: number) {
    if (withMouse) return;
    pickedByHold.current = true;
    setSelected((now) => (now.includes(id) ? now : [...now, id]));
    hapticTap();
    announce(`${binders.find((b) => b.id === id)?.name ?? 'Binder'} picked. Tap more binders to pick them.`);
  }

  // The mouse button held on a binder: pick it, just as a held finger does
  function holdPick(id: string) {
    setSelected((now) => (now.includes(id) ? now : [...now, id]));
    announce(`${binders.find((b) => b.id === id)?.name ?? 'Binder'} picked. Click more binders to pick them.`);
  }

  // Which box (Edit, Copy or Delete) the picked-up binder is over, if any.
  // Only a finger has the boxes. The finger's place is measured from the
  // screen's own corner, the same as the boxes' places.
  function zoneAt(d: Drag): Zone | null {
    if (withMouse || !d.lifted) return null;
    const x = d.absX - screenAt.current.x;
    const y = d.absY - screenAt.current.y;
    for (const { zone } of ZONES) {
      const box = zoneBoxes.current[zone];
      if (!box) continue;
      const top = barTop.current + box.y;
      // A little extra room below, so a thumb needn't be exact
      if (x >= box.x && x <= box.x + box.w && y >= top && y <= top + box.h + 24) return zone;
    }
    return null;
  }

  // The finger (or mouse) moved: once it has moved far enough, the binder
  // is picked up (with a small buzz on a phone) and follows it
  function moveDrag(dx: number, dy: number, absX: number, absY: number) {
    setDrag((d) => {
      if (!d) return d;
      const lifted = d.lifted || withMouse || Math.hypot(dx, dy) >= LIFT_DISTANCE;
      if (lifted && !d.lifted) hapticTap();
      return { ...d, dx, dy, absX, absY, lifted };
    });
  }

  // Let go: move the binder to its new spot (if it changed). (This also
  // runs after a plain tap or click, when nothing was dragged.)
  // Let go over Edit, Copy or Delete: do that to the binder instead.
  function endDrag() {
    // The finger that picked a binder lets go: that isn't a tap, so it mustn't open the binder
    if (pickedByHold.current) { pickedByHold.current = false; dragEnded.current = Date.now(); }
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    dragEnded.current = Date.now();
    if (!d.lifted) return;
    const zone = zoneAt(d);
    if (zone === 'edit') { setEditingId(d.id); return; }
    if (zone === 'copy') { copyBinders([d.id]); return; }
    if (zone === 'delete') { setDeletingId(d.id); return; }
    if (zone === 'reset') { resetValue([d.id]); return; }
    if (zone === 'select') { setSelected([d.id]); announce(`${binders.find((b) => b.id === d.id)?.name ?? 'Binder'} picked. Tap more binders to pick them.`); return; }
    const to = dropSpot(d);
    if (to !== d.from) moveBinderTo(d.id, to);
  }

  // Opening a binder: not straight after dragging one (letting go also
  // counts as a tap on it)
  function openBinder(id: string) {
    if (dragRef.current || Date.now() - dragEnded.current < 400) return;
    markOpened(id);
    router.push(`/binders/${encodeURIComponent(id)}`);
  }

  // The binder being dragged, for the floating copy that follows the finger
  const dragged = drag?.lifted ? binders.find((b) => b.id === drag.id) : undefined;

  const editing = editingId ? binders.find((b) => b.id === editingId) : undefined;
  const deleting = deletingId ? binders.find((b) => b.id === deletingId) : undefined;

  // The part above the binders: search, "Saved on this device only" (when it is) and the Sort button
  // (the Binders / Lists / Decks switch is up in the screen's header)
  const header = (
    <View style={styles.header}>
      <View style={styles.headerTop} onLayout={(event) => setCoverH(event.nativeEvent.layout.height)}>
        <BinderSearch />
      </View>
      <SyncNoticeBanner />
      <ShelfSortBar area="binders" onSelect={toggleSelectMode} picking={picking} />
      {showKeyHints && (
        <Button label="Keyboard shortcuts" kind="plain" icon="keypad-outline" onPress={() => setShortcutsOpen(true)}
                style={styles.moreButton} />
      )}
    </View>
  );

  return (
    // The keyboard pushes everything up instead of covering the search bar
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                          keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      {/* The screen's own box, measured for the floating binder */}
      <View ref={screenRef} style={styles.fill} collapsable={false} onLayout={(event) => { screenHeight.current = event.nativeEvent.layout.height; }}>
      {/* The shelf: a FlatList with "numColumns" lays the binders out in
          rows of that many. ("key" makes it start fresh when the number
          across changes, like a phone turned sideways: a FlatList can't
          change it while drawn.) It can't scroll while a finger rests on
          a binder (that finger is moving the binder instead). */}
      <FlatList
        ref={listRef}
        // The keyboard asked to scroll to a row that isn't measured yet: go
        // by the average row height instead
        onScrollToIndexFailed={(info) => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })}
        key={`columns-${columns}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? [styles.shelfRow, { width: gridWidth, gap: gapX }] : undefined}
        scrollEnabled={!drag}
        onScroll={(event) => { scrollY.current = event.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        data={shown}
        keyExtractor={(binder) => binder.id}
        ListHeaderComponent={header}
        // The header (with the search's drop-down list) is drawn on top of
        // the rows below it
        ListHeaderComponentStyle={styles.headerOnTop}
        contentContainerStyle={[styles.list, { gap: gapY, paddingBottom: ADD_BUTTON_ROOM }]}
        // Taps on buttons work even while the keyboard is up
        keyboardShouldPersistTaps="handled"
        // Pull down to load the binders again
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
        // No binders yet: an intentional empty shelf, not a blank screen (or,
        // for an account that hasn't loaded, saying so)
        ListEmptyComponent={nothingKind === 'empty' ? <EmptyShelf /> : <AccountNotLoaded kind={nothingKind} />}
        // The message line under the shelf
        ListFooterComponent={
          message.text
            ? <SymbolText inline style={[styles.message, { color: message.error ? colors.error : colors.muted }]} accessibilityLiveRegion="polite">{message.text}</SymbolText>
            : undefined
        }
        // Redraw the binders as one is dragged, and when the mouse or
        // finger changes (the list only redraws them when this changes)
        extraData={tileExtras}
        renderItem={({ item: binder, index }) => {
          const shift = shiftFor(index);
          return (
            <BinderTile
              binder={binder}
              count={counts[binder.id] ?? 0}
              worth={worths[binder.id]}
              store={priceStore}
              width={tile}
              position={`${index + 1} of ${shown.length}`}
              withMouse={withMouse}
              shiftX={shift.x}
              shiftY={shift.y}
              lifted={drag?.lifted === true && drag.id === binder.id}
              onMeasure={(height) => { tileHeight.current = height; }}
              onDragStart={(absX, absY) => startDrag(binder.id, index, absX, absY)}
              onDragMove={moveDrag}
              onDragEnd={endDrag}
              selected={selected.includes(binder.id)}
              picking={picking}
              shared={isShared(binder.id)}
              cursor={binder.id === cursor}
              onHoldPick={() => holdPick(binder.id)}
              // With Ctrl held, a click picks the binder instead of opening it
              // A finger that has just held a binder to pick it lets go: that release also arrives as a tap, which
              // would un-pick the binder again at once and make the bar vanish. So with a finger, a tap right
              // after (or during) a hold-pick does nothing.
              onOpen={() => {
                if (!withMouse && (pickedByHold.current || Date.now() - dragEnded.current < 400)) return;
                if (ctrlHeld.current || picking) toggleSelected(binder.id);
                else openBinder(binder.id);
              }}
              onEdit={() => setEditingId(binder.id)}
              onCopy={() => copyBinders([binder.id])}
              onDelete={() => setDeletingId(binder.id)}
              onMove={(by) => moveBinder(binder.id, by)}
            />
          );
        }}
      />

      {/* The binder being dragged, floating under the finger (over
          everything else on the screen) */}
      {dragged && drag && (
        <View pointerEvents="none"
              style={[styles.floating, {
                width: tile,
                left: drag.absX - screenAt.current.x - tile / 2,
                top: drag.absY - screenAt.current.y - tile * 0.6,
              }]}>
          <ClosedBinder width={tile} name={dragged.name} colorCode={dragged.color} cover={dragged.cover} nameLayout={dragged.nameLayout} lifted />
        </View>
      )}

      {/* The red "+": opens the New binder window (name, cover symbol and color, or Upload .CSV) */}
      {/* (Hidden while picking, so it can't be tapped by mistake) */}
      {!picking && <RoundAddButton label="Add binder" onPress={() => setNewOpen(true)} disabled={adding} />}

      {/* While binders are picked: the floating bar over the top (Edit with one picked, Copy, Reset value, Delete) */}
      {picking && !drag?.lifted && (
        <ShelfSelectionBar
          count={selected.length} noun="binder" total={binders.length} busy={adding} coverHeight={coverH}
          onEdit={() => { setEditingId(selected[0]); setSelected([]); }}
          onCopy={() => { const ids = selected; setSelected([]); copyBinders(ids); }}
          onReset={() => { const ids = selected; setSelected([]); resetValue(ids); }}
          onShare={() => { setSharingId(selected[0]); setSelected([]); }}
          onDelete={() => { const ids = selected; setSelected([]); deleteBinders(ids); }}
          onSelectAll={pickAll}
          onDone={stopPicking}
        />
      )}

      {/* While a binder is held with a finger: five small boxes along the top,
          Edit on the left, Copy in the middle and a red Delete on the right.
          Let go over one to do it (Delete still asks "Are you sure?"); the
          box under the binder lights up. */}
      {drag?.lifted && !withMouse && (
        <View style={[styles.zoneBar, { backgroundColor: colors.bg, minHeight: SHELF_PADDING + coverH + 4 }]}
              onLayout={(event) => { const l = event.nativeEvent.layout; barTop.current = l.y; barBottom.current = l.y + l.height; }}>
          {ZONES.map(({ zone, label, icon }) => {
            const over = zoneAt(drag) === zone;
            const red = zone === 'delete';
            return (
              <View
                key={zone}
                onLayout={(event) => { const l = event.nativeEvent.layout; zoneBoxes.current[zone] = { x: l.x, y: l.y, w: l.width, h: l.height }; }}
                style={[
                  styles.zone,
                  {
                    backgroundColor: red ? colors.danger : colors.surface,
                    borderColor: over ? colors.accent : red ? colors.danger : colors.border,
                  },
                  over && styles.zoneOver,
                ]}
              >
                <Ionicons name={icon} size={24} color={red ? '#ffffff' : colors.text} />
                <Text style={[styles.zoneText, { color: red ? '#ffffff' : colors.text }]} numberOfLines={2}>{label}</Text>
              </View>
            );
          })}
        </View>
      )}
      </View>

      {/* The windows (each drawn only while it's open) */}
      {newOpen && (
        <NewBinderDialog
          onCreate={(name, color, cover, nameLayout) => { setNewOpen(false); addBinder({ name, color, cover, ...(nameLayout === 'spine' ? { nameLayout } : {}) }); }}
          onUpload={(binder) => { setNewOpen(false); addUploadedBinder(binder); }}
          onImport={importIntoNewBinder}
          onCancel={() => setNewOpen(false)}
        />
      )}
      {editing && (
        <BinderPropertiesDialog
          binder={editing}
          cardCount={counts[editing.id] ?? 0}
          onSave={(changes) => { setEditingId(null); saveChanges(editing.id, changes); }}
          onCancel={() => setEditingId(null)}
        />
      )}
      {deleting && (
        <DeleteBinderDialog
          binder={deleting}
          cardCount={counts[deleting.id] ?? 0}
          localMode={localMode}
          onDelete={() => { setDeletingId(null); deleteBinder(deleting.id); }}
          onCancel={() => setDeletingId(null)}
        />
      )}
      {/* Share: the QR code window */}
      {sharingId && <ShareDialog kind="binder" id={sharingId} name={binders.find((b) => b.id === sharingId)?.name ?? ''} onClose={() => setSharingId(null)} />}
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} shortcuts={shelfShortcuts} />
    </KeyboardAvoidingView>
  );
}

/* ---------------------------------------------------------------------
   ONE BINDER ON THE SHELF
   The closed binder (its cover, with its name on the label and its
   symbol), and its card count under it. Tap it to open it.
   Moving it: with a finger, rest it on the binder for a moment (HOLD_TO_PICK_MS)
   and it is picked up; then slide it (moving sooner scrolls the shelf
   instead). While it is held, boxes (Edit, Copy, Reset value, Delete, Select multiple) show along the
   top of the screen to drop it on. (Holding it picks it; there is no
   separate options pop-up any more: the bar at the top has the options.)
   While a binder is being dragged, each one is drawn "shiftX / shiftY"
   points from its spot (to make room), and the dragged one is faded,
   showing where it will land.
   --------------------------------------------------------------------- */

function BinderTile(props: {
  binder: Binder;
  count: number;
  worth: string | undefined;  // what its cards are worth, like "$34.50" (missing until prices arrive)
  store: keyof typeof STORE_ICONS;   // the price store chosen in Settings, for its icon
  width: number;
  position: string;           // "2 of 5", for screen readers
  withMouse: boolean;
  shiftX: number;
  shiftY: number;
  lifted: boolean;            // it's the one being dragged
  selected: boolean;          // it's picked (Ctrl-click, or Space): drawn with a frame and a tick
  picking: boolean;           // the shelf is in picking mode: a binder not yet picked shows an empty circle
  shared: boolean;            // it has a share link: drawn with a small QR badge
  cursor: boolean;            // the keyboard is on it: drawn with an outline
  onMeasure: (height: number) => void;
  onDragStart: (absX: number, absY: number) => void;
  onDragMove: (dx: number, dy: number, absX: number, absY: number) => void;
  onDragEnd: () => void;
  onHoldPick: () => void;     // the mouse button was held on it
  onOpen: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  // A narrow tile (a phone's 100-point binders): the caption goes on two lines
  const stacked = props.width < 140;
  const { binder, count, worth, store, width, position, withMouse, shiftX, shiftY, lifted, selected, cursor } = props;
  const colors = useColors();

  // The drag. With a finger it only starts once the finger has rested
  // still for HOLD_TO_PICK_MS; with a mouse, once it has moved a few points with
  // the button held down. x and y count from where it started.
  const pan = usePanGesture({
    runOnJS: true,
    activateAfterLongPress: withMouse ? 0 : HOLD_TO_PICK_MS,
    minDistance: withMouse ? 6 : undefined,
    // On the website: let a finger's up-and-down swipe scroll the shelf. The
    // gesture would otherwise tell the browser "don't scroll here" (touch-action
    // none) over every binder. The detector's own touchAction prop below is not
    // enough.
    // @ts-expect-error touchAction works on the website but isn't in the typed list
    touchAction: 'pan-y',
    onActivate: (event) => {
      props.onDragStart(event.absoluteX - event.translationX, event.absoluteY - event.translationY);
      if (withMouse) props.onDragMove(event.translationX, event.translationY, event.absoluteX, event.absoluteY);
    },
    onUpdate: (event) => props.onDragMove(event.translationX, event.translationY, event.absoluteX, event.absoluteY),
    onFinalize: () => props.onDragEnd(),
  });

  return (
    // "pan-y" lets a phone's web browser scroll the shelf up and down
    // itself; resting first still moves the binder
    <GestureDetector gesture={pan} touchAction="pan-y">
      <View
        onLayout={(event) => props.onMeasure(event.nativeEvent.layout.height)}
        style={[
          { width, transform: [{ translateX: shiftX }, { translateY: shiftY }] },
          lifted && styles.landing,
          withMouse && styles.grab,
        ]}
      >
        {/* The binder itself: tap to open. Holding it picks it: a finger's hold is timed by the drag code,
            the mouse button's by onLongPress here (after which letting go doesn't also count as a click). */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${binder.name}, ${cardCountText(count)}. Binder ${position}.`}
          accessibilityHint="Opens the binder. Hold to pick it."
          accessibilityActions={[
            { name: 'edit', label: 'Edit' },
            { name: 'copy', label: 'Copy' },
            { name: 'delete', label: 'Delete' },
            { name: 'earlier', label: 'Move earlier' },
            { name: 'later', label: 'Move later' },
          ]}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            if (action === 'edit') props.onEdit();
            else if (action === 'copy') props.onCopy();
            else if (action === 'delete') props.onDelete();
            else props.onMove(action === 'earlier' ? -1 : 1);
          }}
          onPress={props.onOpen}
          onLongPress={withMouse ? props.onHoldPick : undefined}
          delayLongPress={HOLD_TO_PICK_MS}
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
        >
          {/* The binder, with a frame and a tick over it while it's picked */}
          <View>
            <ClosedBinder width={width} name={binder.name} colorCode={binder.color} cover={binder.cover} nameLayout={binder.nameLayout} />
            {props.shared && <ShareBadge size={Math.round(width * 0.22)} />}
            {/* An outline just outside the binder while the keyboard is on it */}
            {cursor && <View pointerEvents="none" style={[styles.cursorFrame, { borderColor: colors.text }]} />}
            {/* An empty circle in the corner of every binder while picking, so it is plain they can be picked */}
            {props.picking && !selected && (
              <View pointerEvents="none" style={styles.pickCircleBox}>
                <View style={[styles.pickCircle, { borderColor: colors.muted, backgroundColor: `${colors.bg}b3` }]} />
              </View>
            )}
            {selected && (
              <View pointerEvents="none" style={[styles.pickedFrame, { borderColor: colors.accent }]}>
                <View style={[styles.pickedTick, { backgroundColor: colors.accent }]}>
                  <Ionicons name="checkmark" size={16} color="#fff" />
                </View>
              </View>
            )}
          </View>
          {/* The card count, then a dot, the price store's icon and what the binder's cards are worth
              (left off for an empty binder, and until the prices have arrived). On a narrow tile (a phone)
              they don't fit side by side, so the count goes on one line and the icon and worth on the next. */}
          <View style={[styles.captionRow, stacked && styles.captionStacked]}>
            <Text style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{cardCountText(count)}</Text>
            {worth !== undefined && count > 0 ? (
              <>
                {!stacked && <Text style={[styles.caption, { color: colors.muted }]}>·</Text>}
                <View style={styles.worthLine}>
                  <Image source={STORE_ICONS[store]} style={styles.storeIcon} contentFit="contain" />
                  <Text style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{worth}</Text>
                </View>
              </>
            ) : null}
          </View>
        </Pressable>
      </View>
    </GestureDetector>
  );
}

/* ---------------------------------------------------------------------
   THE EMPTY SHELF
   What shows when there are no binders: a picture, a line saying the
   shelf is empty, and how to make the first binder (the red "+").
   --------------------------------------------------------------------- */

function EmptyShelf() {
  const colors = useColors();
  return (
    <View style={[styles.empty, { borderColor: colors.border }]}>
      <Ionicons name="albums-outline" size={56} color={colors.muted} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>Your shelf is empty</Text>
      <Text style={[styles.emptyText, { color: colors.muted }]}>
        Tap the red + to make one, with a cover of your choice.
      </Text>
    </View>
  );
}

// The shelf's look. Everything sits in a column no wider than
// MAX_CONTENT_WIDTH, centered on big screens.
const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { padding: SHELF_PADDING, paddingTop: TOP_SEARCH_GAP, width: '100%', maxWidth: SHELF_MAX_WIDTH, alignSelf: 'center', flexGrow: 1 },
  // (the search bar and Sort button sit in the same column as every top search bar)
  header: { gap: 10, marginBottom: 4, ...TOP_SEARCH_PLACE },
  headerOnTop: { zIndex: 10 },
  // The search box (the floating selection bar is laid over it)
  headerTop: { gap: 10 },
  moreButton: { alignSelf: 'flex-start', minHeight: 36 },
  message: { fontSize: 15, textAlign: 'center', marginTop: 8 },
  // One row of binders: as wide as the binders in it, centered
  shelfRow: { alignSelf: 'center' },
  // A binder and its card count, stacked
  tile: { alignItems: 'center', gap: 8 },
  caption: { fontSize: 13 },
  // The count, dot, store icon and worth in one line
  captionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  // On a narrow tile: the count above, the icon and worth below, both centered
  captionStacked: { flexDirection: 'column', gap: 2 },
  worthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  storeIcon: { width: 13, height: 13, padding: 1, borderRadius: 3, backgroundColor: '#ffffff' },
  pressed: { opacity: 0.7 },
  // The dragged binder's spot: faded, showing where it will land
  landing: { opacity: 0.3 },
  // With a mouse, the pointer shows a hand over a binder (it can be dragged)
  grab: { cursor: 'grab' },
  // The floating copy of a dragged binder
  floating: { position: 'absolute', zIndex: 50 },
  // The Edit / Copy / Delete boxes along the top while a binder is held
  zoneBar: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, zIndex: 60 },
  zone: { flex: 1, minHeight: 64, borderRadius: RADIUS, borderWidth: 2, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  zoneOver: { transform: [{ scale: 1.06 }] },
  zoneText: { fontSize: 10.5, fontWeight: '700', textAlign: 'center' },
  // The names of the picked binders, above the Copy and Delete buttons
  selectionText: { fontSize: 15, lineHeight: 22, marginBottom: 12 },
  // A picked binder: a frame over it, and a tick in its top corner
  pickedFrame: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderRadius: RADIUS, alignItems: 'flex-end' },
  // The keyboard's place: an outline around the binder (a little outside it)
  cursorFrame: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderWidth: 2, borderRadius: RADIUS + 3, borderStyle: 'dashed' },
  pickedTick: { margin: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pickCircleBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'flex-end' },
  pickCircle: { margin: 7, width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  empty: { alignItems: 'center', gap: 10, padding: 28, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RADIUS * 1.4, marginTop: 8 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center', marginBottom: 6 },
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  welcomeTitle: { fontSize: 24, fontWeight: '700' },
  welcomeText: { fontSize: 16, textAlign: 'center', lineHeight: 22, maxWidth: 420 },
});
