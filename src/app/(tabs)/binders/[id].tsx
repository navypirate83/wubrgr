/* =====================================================================
   ONE BINDER: ITS CARDS (/binders/<id>)
   A binder opens as a LIST of its cards (the usual way) or a GRID of card
   pictures: the buttons under the search bar switch between them, and the
   app remembers your choice (see lib/binderView.ts and
   components/binder/CardList.tsx).
   (The old "Binder" view, with pages of pockets you could turn, drag cards
   around in and tidy with Clean-up, has been taken out. The cards still
   keep their saved place numbers inside the binder, so nothing is lost,
   but this screen no longer shows or moves them.)
   Tapping a card in the list or grid opens its card screen. A red "+" in
   the corner opens the Card Finder aimed at the binder's next empty spot
   (adding a page when every spot is full). Holding a card picks it, and
   more can be picked to move or delete them together.
   On a computer, card pictures dragged in from Scryfall or EDHREC onto the
   cards are added, and the D key downloads the binder.
   Every change is saved on this device straight away, then to your account
   a moment later (the check mark in the header shows when it is saved).
   ===================================================================== */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { TOP_SEARCH_PLACE } from '@/components/SearchField';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccount } from '@/hooks/useAccount';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import { useColors } from '@/hooks/useTheme';
import { useShortcutKeys, useShowKeyHints } from '@/hooks/useShortcutKeys';
import { useCardAreaDrop } from '@/hooks/useCardAreaDrop';
import ShortcutsDialog, { type Shortcut } from '@/components/ShortcutsDialog';
import PopupWindow from '@/components/PopupWindow';
import Button from '@/components/Button';
import TextField from '@/components/TextField';
import BinderSearch from '@/components/binders/BinderSearch';
import CardList, { type CardEntry } from '@/components/binder/CardList';
import ViewSwitch, { ToolButton } from '@/components/binder/ViewSwitch';
import ShareDialog from '@/components/share/ShareDialog';
import AddCardsButton from '@/components/binder/AddCardsButton';
import CardScreen, { BINDER_ICON, DECK_ICON, LIST_ICON } from '@/components/binder/CardScreen';
import AddToListDialog from '@/components/binder/AddToListDialog';
import AddToDeckDialog from '@/components/binder/AddToDeckDialog';
import { applyEdit, type CardEdit } from '@/lib/cardEdit';
import ShelfSwitch from '@/components/binders/ShelfSwitch';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import MoveCardDialog from '@/components/binder/MoveCardDialog';
import MoveManyDialog from '@/components/binder/MoveManyDialog';
import SelectionBar, { SelectionCover } from '@/components/binder/SelectionBar';
import { useCardSelection } from '@/hooks/useCardSelection';
import {
  MAX_COPIES, binderDirtyStamp, binderName, binderPages, cardCount, findBinder, firstEmptyPocket, isLocalMode, loadBinder,
  loadBinderList, pocketKey, sameEntry, saveBinder, saveBinderList, withCount, type BinderCard, type BinderCards,
} from '@/lib/binderStorage';
import { DriveError, initGoogleSignIn, isSignedIn, signInWithGoogle, syncBinder, updateBinderDetails } from '@/lib/googleDrive';
import { RequestError } from '@/lib/http';
import { binderCardFrom, lookupFromDrop } from '@/lib/cardDrop';
import { loadOneCard } from '@/lib/scryfall';
import { copyBinderText, downloadBinderCsv, downloadBinderText } from '@/lib/binderDownload';
import ImportCardsDialog from '@/components/ImportCardsDialog';
import DownloadDialog from '@/components/DownloadDialog';
import { cardsForCollection, placeInBinder } from '@/lib/collectionImport';
import { summaryText, type ImportSummary } from '@/lib/deckImportRun';
import type { ImportedDeck } from '@/lib/deckImport';
import { layoutKey, onLayoutChange } from '@/lib/pageLayout';
import { cardsAcross, binderSort, binderSortReversed, binderViewMode, onBinderViewChange, onCardsAcrossChange, sortHeadersOn } from '@/lib/binderView';
import { headerFor, sortEntries } from '@/lib/binderSort';
import { isSearching, makeNameFilter } from '@/lib/nameFilter';
import { fillDetails, finishParam } from '@/lib/cardDetails';
import { fillMissingPrices } from '@/lib/addedPrice';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { askYesNo, showMessage } from '@/lib/dialogs';
import SymbolText from '@/components/SymbolText';

/* ---------------------------------------------------------------------
   SETTINGS
   --------------------------------------------------------------------- */

// Saving to Drive: wait this long after a change (so quick changes go
// together in one save), and this long before trying a failed save again
const DRIVE_SAVE_DELAY_MS = 1200;
const DRIVE_RETRY_MS = 30000;

// The keys listed in this screen's Keyboard shortcuts window (computers)
const binderShortcuts: Shortcut[] = [
  { keys: 'D', does: 'Download this binder as a .CSV file' },
  { keys: '?', does: 'Show this list' },
];

/* ---------------------------------------------------------------------
   SMALL HELPERS
   --------------------------------------------------------------------- */

// The page number of a pocket key ("3-5" → 3), and its pocket number (→ 5)
const pageOf = (key: string) => Number(key.split('-')[0]);
const slotOf = (key: string) => Number(key.split('-')[1]);

// The Card Finder's address for one pocket. If the pocket holds a card,
// it also says which card to open (the same set / number / face /
// language / foil as a shared link). Either way it carries this binder,
// page and pocket along, so "+" over there puts the card in this pocket.
function searchLinkFor(binderId: string, key: string, card?: BinderCard): string {
  const params = new URLSearchParams();
  if (card) {
    params.set('set', card.set);
    params.set('number', card.number);
    if (card.face === 1) params.set('face', 'back');
    if (card.lang) params.set('lang', card.lang);   // e.g. "ja" for Japanese
    const finish = finishParam(card);               // opens with Foil (or Etched) already on
    if (finish) params.set('foil', finish);
  }
  params.set('binder', binderId);
  params.set('binderPage', String(pageOf(key)));
  params.set('binderSlot', String(slotOf(key)));
  return `/search?${params}`;
}

// Each binder gets a fresh screen (so moving from one binder to another
// starts again from scratch): "key" makes React draw a new one. The same
// happens when the page layout changes in Settings: the cards have been
// moved to the new layout, so the screen starts again with them.
// What "Move / Add" offers for several selected cards (each opens its own list to choose from). A binder or a
// list takes the cards away from here; a deck only gets a copy, because a deck isn't part of your collection.
const MOVE_MANY = [
  { id: 'binder', label: 'Move to a binder', hint: 'They leave this binder' },
  { id: 'list', label: 'Move to a list', hint: 'They leave this binder' },
  { id: 'deck', label: 'Add to a deck', hint: 'They stay in this binder' },
];

export default function BinderScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const layout = useSyncExternalStore(onLayoutChange, layoutKey, layoutKey);
  return <BinderView key={`${id} ${layout}`} binderId={id} />;
}

function BinderView({ binderId }: { binderId: string }) {
  const colors = useColors();
  // Show the keyboard shortcuts button? (Computers only: see useShortcutKeys)
  const showKeyHints = useShowKeyHints();
  const navigation = useNavigation();
  const { usingBinders } = useAccount();
  const params = useLocalSearchParams<{ page?: string; highlight?: string }>();
  const binder = findBinder(binderId);
  const { announce } = useAnnouncer();

  /* ----- The cards, and saving them ----- */

  // This binder's cards (this device's working copy). "cardsRef" always
  // holds the newest copy, for code that runs later (timers, Drive).
  const [cards, setCardsState] = useState<BinderCards>(() => loadBinder(binderId));
  const cardsRef = useRef(cards);

  // How many pages: the binder's own number, but never fewer than the
  // highest page that has a card on it, so no card is ever out of sight.
  // (Worked out each time, so a page added by the "+" button, or a card
  // added on a new page, shows up straight away.)
  const highestUsed = useMemo(() => Math.max(0, ...Object.keys(cards).map(pageOf)), [cards]);
  const totalPages = Math.max(binderPages(binderId), highestUsed);

  // Keep a new set of cards: save it on this device and show it.
  // Returns false (and changes nothing) if saving isn't working.
  function commit(next: BinderCards): boolean {
    if (!saveBinder(next, binderId)) return false;
    cardsRef.current = next;
    setCardsState(next);
    return true;
  }

  // Coming back to this binder (from the Card Finder, which may have
  // added a card): show this device's newest copy of the cards
  useFocusEffect(useCallback(() => {
    const fresh = loadBinder(binderId);
    if (JSON.stringify(fresh) !== JSON.stringify(cardsRef.current)) {
      cardsRef.current = fresh;
      setCardsState(fresh);
    }
  }, [binderId]));

  /* ----- How the cards are shown: a list, a grid or the binder's pockets ----- */

  // The view and sort chosen (remembered on this device)
  const mode = useSyncExternalStore(onBinderViewChange, binderViewMode, binderViewMode);
  const sort = useSyncExternalStore(onBinderViewChange, binderSort, binderSort);
  const reversed = useSyncExternalStore(onBinderViewChange, binderSortReversed, binderSortReversed);
  // The room beside the side menu (the whole window on a phone)
  const contentWidth = useContentWidth();
  // How big the grid's pictures are at least (the website can zoom them)
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  // The cards for the list and grid. First as they come (the prices and
  // the cards' details are looked up from these), then put in the order
  // chosen (see lib/binderSort.ts: some orders need the details and the
  // prices, so until they arrive the cards are in name order).
  const baseEntries = useMemo<CardEntry[]>(() => Object.entries(cards).map(([key, card]) => ({ key, card })), [cards]);
  // What's typed in the search bar (while it searches this binder): the
  // cards narrow to those whose name matches, as you type (a forgiving
  // search). In the Binder view the matches are shown on their own, as a
  // grid, and tapping one jumps to its pocket.
  const [query, setQuery] = useState('');
  const [clearToken, setClearToken] = useState(0);
  const searching = isSearching(query);
  const nameFilter = useMemo(() => makeNameFilter(baseEntries, (entry) => entry.card.name), [baseEntries]);
  const matchingEntries = useMemo(() => (searching ? nameFilter(query) : baseEntries), [searching, nameFilter, query, baseEntries]);
  // What the cards are worth at the store chosen in Settings (for the line
  // above the cards in every view, and the prices in the list). The cards are
  // looked up on the internet for this, and the answers are kept for a while.
  const prices = useBinderPrices(baseEntries);
  const entries = useMemo<CardEntry[]>(
    () => sortEntries(matchingEntries, sort, reversed, { printings: prices.printings, prices: prices.eachByKey, currency: prices.currency, slot: prices.slot }),
    [matchingEntries, sort, reversed, prices.printings, prices.eachByKey],
  );
  // Which group each card falls under for the sort in use, so the List and
  // Grid views can put a header bar between the groups.
  // (None at all if they're turned off in Settings.)
  const headersOn = useSyncExternalStore(onBinderViewChange, sortHeadersOn, sortHeadersOn);
  const headerOf = useCallback(
    (entry: CardEntry) => (!headersOn ? null : headerFor(entry, sort, { printings: prices.printings })),
    [headersOn, sort, prices.printings],
  );
  // Once the lookup arrives, save the missing details with the cards (once:
  // after that they have them, so there's nothing left to fill in). A card
  // with no "price when added" (from before prices were recorded) gets
  // today's price the same way, so its price tracking starts now (see
  // addedPrice.ts).
  useEffect(() => {
    if (!prices.fresh) return;
    const detailed = fillDetails(cardsRef.current, prices.fresh.printings);
    const filled = fillMissingPrices(detailed ?? cardsRef.current, prices.fresh.printings, prices.fresh.book) ?? detailed;
    if (filled && commit(filled)) scheduleDriveSave();
  }, [prices.fresh, cards]);

  /* =====================================================================
     SAVING TO GOOGLE DRIVE
     The binder's real home is its file in Google Drive. This screen works
     on the device's copy and keeps Drive up to date:
     - When it opens, it fetches the binder from Drive (in case it was
       changed on another device), or sends this device's changes.
     - After each change, it saves to Drive a moment later.
     - If the Google sign-in has run out, changes are kept on this device
       and a "Connect Drive" button appears to sign in again and save.
     ===================================================================== */

  // The save status: 'saved', 'saving', 'error', or 'signed-out' (which
  // shows the Connect Drive button)
  const [status, setStatus] = useState<{ state: string; text: string }>({ state: '', text: '' });
  const driveSaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A note to read out to screen readers once a change is saved (like
  // "✓ Moved to Blue, page 1"). Nothing is written on the screen: the
  // check mark in the header shows that it saved.
  const savedNote = useRef<string | null>(null);
  function sayNote() {
    if (savedNote.current) announce(savedNote.current.replace('✓ ', ''));
    savedNote.current = null;
  }
  // Bring this binder up to date with Google Drive now.
  async function syncWithDrive() {
    clearTimeout(driveSaveTimer.current);
    if (isLocalMode()) {
      // Used locally: every change is already saved on this device.
      setStatus({ state: 'saved', text: 'Saved on this device.' });
      sayNote();
      return;
    }
    if (!isSignedIn()) {
      setStatus({ state: 'signed-out', text: binderDirtyStamp(binderId) ? 'Not saved yet' : '' });
      return;
    }
    setStatus({ state: 'saving', text: 'Saving…' });
    const before = JSON.stringify(cardsRef.current);
    try {
      const fresh = await syncBinder(binderId);
      // Drive had a different version (changed elsewhere): show that one.
      if (JSON.stringify(fresh) !== before) {
        cardsRef.current = fresh;
        setCardsState(fresh);
      }
      setStatus({ state: 'saved', text: 'Saved.' });
      sayNote();
    } catch (err) {
      if (err instanceof DriveError && err.signedOut) {
        setStatus({ state: 'signed-out', text: 'Not saved yet' });
        return;
      }
      // No internet, or a Drive problem: the changes are safe on this
      // device, so say so, and try again in a while.
      setStatus({ state: 'error', text: err instanceof RequestError && err.offline
        ? 'Offline: changes are kept on this device'
        : 'Couldn\'t save yet: will try again' });
      driveSaveTimer.current = setTimeout(() => syncRef.current(), DRIVE_RETRY_MS);
    }
  }
  // The newest syncWithDrive, for timers set earlier
  const syncRef = useRef(syncWithDrive);
  syncRef.current = syncWithDrive;

  // After a change: save to Drive in a moment (restarting the wait if
  // more changes come in quickly).
  function scheduleDriveSave() {
    clearTimeout(driveSaveTimer.current);
    if (isLocalMode()) { syncWithDrive(); return; }
    if (!isSignedIn()) { setStatus({ state: 'signed-out', text: 'Not saved yet' }); return; }
    setStatus({ state: 'saving', text: 'Saving…' });
    driveSaveTimer.current = setTimeout(() => syncRef.current(), DRIVE_SAVE_DELAY_MS);
  }

  // When the screen opens: get Google's sign-in ready (for Connect Drive,
  // on the web) and bring the binder up to date. On the web, when the
  // internet comes back, save straight away if there are changes waiting.
  useEffect(() => {
    if (Platform.OS === 'web') initGoogleSignIn().catch(() => { /* the Connect button explains if needed */ });
    syncRef.current();
    const onOnline = () => {
      if (!isLocalMode() && binderDirtyStamp(binderId)) syncRef.current();
    };
    if (Platform.OS === 'web') window.addEventListener('online', onOnline);
    return () => {
      if (Platform.OS === 'web') window.removeEventListener('online', onOnline);
      clearTimeout(driveSaveTimer.current);
    };
  }, [binderId]);

  // "Connect Drive": sign in to Google again, then save.
  async function connectDrive() {
    try {
      await signInWithGoogle();
      syncWithDrive();
    } catch (err) {
      showMessage('Couldn\'t sign in', (err as Error).message);
    }
  }

  /* =====================================================================
     CHANGING CARDS
     ===================================================================== */

  // Take a card out of its pocket (all its copies), and save.
  function removeCard(key: string) {
    const next = { ...cardsRef.current };
    const card = next[key];
    if (!card) return;
    delete next[key];
    if (!commit(next)) { showMessage('Couldn\'t save', 'Saving isn\'t working on this device, so the card could not be removed.'); return; }
    scheduleDriveSave();
    announce(`Removed ${card.name}.`);
  }

  // One more (+1) or one fewer (-1) copy. One fewer on the last copy asks
  // first ("Remove card?") instead. Returns the new number (0 when the
  // Remove window was opened).
  function changeCopies(key: string, step: number): number {
    const card = cardsRef.current[key];
    if (!card) return 0;
    const count = cardCount(card);
    if (step < 0 && count === 1) { setRemovingKey(key); return 0; }
    const now = step > 0 ? Math.min(count + 1, MAX_COPIES) : count - 1;
    if (!commit({ ...cardsRef.current, [key]: withCount(card, now) })) {
      showMessage('Couldn\'t save', 'Saving isn\'t working on this device, so the number could not be changed.');
      return count;
    }
    scheduleDriveSave();
    announce(`${now} ${now === 1 ? 'copy' : 'copies'} of ${card.name}.`);
    return now;
  }
  // Change a card's finish, language or condition (from the card screen's
  // Edit mode: see cardEdit.ts), and save it like any other change
  function editCard(key: string, edit: CardEdit) {
    const card = cardsRef.current[key];
    if (!card) return;
    if (!commit({ ...cardsRef.current, [key]: applyEdit(card, edit) })) {
      showMessage('Couldn\'t save', 'Saving isn\'t working on this device, so the change could not be made.');
      return;
    }
    scheduleDriveSave();
  }
  // Versions that never change between redraws, for the pockets (so the
  // pockets don't all redraw every time something changes)
  const changeCopiesRef = useRef(changeCopies);
  changeCopiesRef.current = changeCopies;
  const onCopies = useCallback((key: string, step: number) => { changeCopiesRef.current(key, step); }, []);

  // The red "+" (List and Grid views): the Card Finder, aimed at this
  // binder's next available spot, the first empty pocket. If every pocket
  // is full, a page is added at the end first and its first pocket is used.
  function addCards() {
    const spot = nextSpot();
    router.push(searchLinkFor(binderId, pocketKey(spot.page, spot.slot)) as never);
  }

  // This binder's next available spot: its first empty pocket. If every
  // pocket is full, a page is added at the end first and its first pocket is
  // used.
  function nextSpot(): { page: number; slot: number } {
    const found = firstEmptyPocket(cardsRef.current, totalPages);
    if (found) return found;
    const pages = totalPages + 1;
    const list = loadBinderList();
    const entry = list.find((b) => b.id === binderId);
    if (entry) {
      entry.pages = pages;
      saveBinderList(list);
      // Tell the account (or Drive) about the new page; if that can't be
      // reached now, the card's save later will carry it
      updateBinderDetails(binderId, { pages }).catch(() => { /* retried when the card is saved */ });
    }
    return { page: pages, slot: 1 };
  }

  // The windows: the card's menu, "Remove card?" and "Move card to…"
  // (each with the pocket it's about), and Keyboard shortcuts
  const [menuKey, setMenuKey] = useState<string | null>(null);
  // A card being added (as a copy) to a list or a deck: which, and the card's pocket
  const [addingTo, setAddingTo] = useState<{ kind: 'list' | 'deck'; key: string } | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);
  // Picking several cards (a long press, in the List and Grid views only) and the pop-up for moving them all to another binder
  const selection = useCardSelection();
  const [movingMany, setMovingMany] = useState<'binder' | 'list' | null>(null);
  // "Add to a deck" for the selected cards: is its window open?
  const [addingManyToDeck, setAddingManyToDeck] = useState(false);
  // The import window (the upload button) and the download window (the download button)
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Is the Share (QR code) window open?
  const [sharing, setSharing] = useState(false);

  // Add the cards of a pasted list or a file to this binder: a printing already
  // here gets more copies; the rest fill the first empty pockets (a page is
  // added when every pocket is full). Cards that couldn't be found are skipped
  // and reported back.
  async function importCards(imported: ImportedDeck): Promise<ImportSummary> {
    const { cards: found, notFound } = await cardsForCollection(imported);
    const placed = placeInBinder(cardsRef.current, totalPages, found);
    if (!commit(placed.cards)) throw new Error('Saving isn\'t working on this device, so the cards could not be added.');
    if (placed.pages > totalPages) {
      // Tell the account (or Drive) about the new pages, the same as adding one card on a new page does
      const all = loadBinderList();
      const entry = all.find((b) => b.id === binderId);
      if (entry) {
        entry.pages = placed.pages;
        saveBinderList(all);
        updateBinderDetails(binderId, { pages: placed.pages }).catch(() => { /* retried when the cards are saved */ });
      }
    }
    scheduleDriveSave();
    return { copies: found.reduce((sum, card) => sum + (card.count ?? 1), 0), notFound };
  }
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Delete every selected card (the bar has already asked), and save
  function deletePicked() {
    const next = { ...cardsRef.current };
    const gone = [...selection.keys].filter((key) => next[key]);
    for (const key of gone) delete next[key];
    selection.clear();
    if (!commit(next)) { showMessage("Could not save", "Saving is not working on this device, so the cards could not be removed."); return; }
    scheduleDriveSave();
    announce(`Deleted ${gone.length} cards.`);
  }

  // The selected cards are safely in another binder: take them all out of this one
  function movedManyOut(note: string) {
    const next = { ...cardsRef.current };
    for (const key of selection.keys) delete next[key];
    const saved = commit(next);
    setMovingMany(null);
    selection.clear();
    // This binder wouldn't save: the cards are in the other place AND still here, so say so plainly
    if (!saved) { showMessage("Couldn't finish the move", "The cards were added to the other place, but saving isn't working on this device, so they could not be taken out of this binder. They are in both places now."); return; }
    savedNote.current = note;   // read out once saved
    scheduleDriveSave();
  }

  // The copies are safely in the other binder: take them out of this one
  // (the whole card if all went, otherwise just lower its count), close
  // the window, and save this binder too.
  function takeMovedCardOut(key: string, note: string, amount: number) {
    const next = { ...cardsRef.current };
    const left = cardCount(next[key]) - amount;
    if (left > 0) next[key] = withCount(next[key], left);
    else delete next[key];
    const saved = commit(next);
    setMovingKey(null);
    // This binder wouldn't save: the card is in the other binder (or on the list) AND still here, so say so plainly
    if (!saved) { showMessage("Couldn't finish the move", "The card was added to the other place, but saving isn't working on this device, so it could not be taken out of this binder. It is in both places now."); return; }
    savedNote.current = note;   // read out once saved
    scheduleDriveSave();
  }

  /* =====================================================================
     A CARD FOUND WITH THE SEARCH BAR
     The search bar opens a binder with "highlight=3-5" in the address:
     turn to that pocket's page and make it glow (until the next touch).
     ===================================================================== */

  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  // A card of this binder was chosen in the search bar (or Return was pressed):
  // show every card again, scroll to it and make it pulse
  function showHere(key: string) {
    setQuery('');
    setHighlightKey(key);
  }
  // Opened from the search bar's results with "?highlight=3-5": make that card pulse
  useEffect(() => {
    const key = params.highlight;
    if (key && /^\d+-\d+$/.test(key)) setHighlightKey(key);
  }, [params.highlight]);
  // On a computer, pressing any key stops the glow (as Help says). Phones
  // have no keyboard events here, so a touch ends it there (see below).
  useEffect(() => {
    if (!highlightKey || Platform.OS !== 'web') return;
    const stop = () => setHighlightKey(null);
    window.addEventListener('keydown', stop);
    return () => window.removeEventListener('keydown', stop);
  }, [highlightKey]);
  /* =====================================================================
     DROPPING A PICTURE ON THE LIST OR GRID (computers: see
     hooks/useCardAreaDrop.web.ts). Let go anywhere over the cards and the
     card is added: one more copy if that exact printing is already here,
     otherwise in the binder's next available pocket. The view shows it
     wherever the sort in use puts it, scrolls to it, and highlights it for
     a moment.
     ===================================================================== */

  const listAreaRef = useRef<ComponentRef<typeof View>>(null);
  const [dropOver, setDropOver] = useState(false);
  // The card just added (highlighted and scrolled to) and the note about it
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [addedNote, setAddedNote] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function flash(key: string, note: string) {
    setFlashKey(key);
    setAddedNote(note);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => { setFlashKey(null); setAddedNote(null); }, 3000);
  }
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  useCardAreaDrop({
    areaRef: listAreaRef,
    enabled: true,
    onOver: setDropOver,
    onDrop: (dataTransfer) => { handleAreaDrop(dataTransfer); },
  });

  async function handleAreaDrop(dataTransfer: DataTransfer) {
    // (Read what was dropped now: the browser only allows it right away.)
    const lookup = lookupFromDrop(dataTransfer);
    if (!lookup) {
      setStatus({ state: 'error', text: 'That isn\'t a card picture from Scryfall or EDHREC' });
      return;
    }
    setStatus({ state: 'saving', text: 'Finding the card…' });
    try {
      const card = binderCardFrom(await loadOneCard(lookup.path), lookup.face);
      // The same printing (and finish) already here: one more copy of it
      const have = Object.entries(cardsRef.current).find(([, existing]) => sameEntry(existing, card));
      let key: string;
      let next: BinderCards;
      if (have) {
        key = have[0];
        if (cardCount(have[1]) >= MAX_COPIES) throw new Error(`You already have ${MAX_COPIES} copies of ${card.name}.`);
        next = { ...cardsRef.current, [key]: withCount(have[1], cardCount(have[1]) + 1) };
      } else {
        const spot = nextSpot();
        key = pocketKey(spot.page, spot.slot);
        next = { ...cardsRef.current, [key]: card };
      }
      if (!commit(next)) throw new Error('Saving isn\'t working on this device, so the card could not be added.');
      savedNote.current = `✓ Added ${card.name}`;   // shown once it's saved
      scheduleDriveSave();
      flash(key, `✓ Added ${card.name}${have ? ' (one more copy)' : ''}`);
      announce(`Added ${card.name}${have ? ', one more copy' : ''}.`);
    } catch (err) {
      setStatus({ state: 'error', text: (err as Error).message });
    }
  }

  /* =====================================================================
     KEYS ON A COMPUTER (anywhere on the screen, not while typing)
       D               download this binder as a .csv file
       ?               the Keyboard shortcuts window
     ===================================================================== */

  // (The arrow keys used to turn pages of the Binder view, which is hidden now, so they do nothing here.)
  useShortcutKeys((event) => {
    if (event.key === '?') {
      event.preventDefault();
      setShortcutsOpen(true);
    } else if (event.key === 'd' || event.key === 'D') {
      event.preventDefault();
      downloadBinderCsv(binderId);
      announce(`Downloading ${binderName(binderId)}.`);
    }
  });

  /* =====================================================================
     THE HEADER: the binder's name with its save check mark (green when
     everything is saved, red while it isn't), then the keyboard shortcuts
     (computers), download and Help buttons. "useLayoutEffect"
     sets it before the screen first shows.
     ===================================================================== */

  // Tapping the check mark says what it means: saved (and where), or why
  // not. Signed out of Google: offer to connect again.
  async function explainStatus() {
    if (status.state === 'signed-out') {
      const yes = await askYesNo('Not saved yet',
        'Your sign-in has run out. Your changes are kept on this device until you sign in again.',
        'Sign in', 'Not now');
      if (yes) connectDrive();
      return;
    }
    if (status.state === 'saved') showMessage('Saved', status.text);
    else showMessage('Not saved yet', status.text || 'Saving…');
  }

  const saved = status.state === 'saved';
  useLayoutEffect(() => {
    if (!binder) return;
    navigation.setOptions({
      title: binder.name,
      // The name, then the check mark
      headerTitle: () => (
        <View style={styles.headerTitle}>
          <SymbolText style={[styles.headerName, { color: colors.text }]} numberOfLines={1}>{binder.name}</SymbolText>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={explainStatus}
                     accessibilityLabel={saved ? 'Saved' : `Not saved yet. ${status.text}`}
                     style={({ pressed }) => pressed && styles.pressed}>
            <Ionicons name="checkmark-circle" size={20} color={saved ? colors.success : colors.error} />
          </Pressable>
        </View>
      ),
      headerRight: () => (
        <View style={styles.headerButtons}>
          {/* The Binders / Lists / Decks switch (phones: a wide screen's side menu has them) */}
          <ShelfSwitch current="binders" />
          {/* Keyboard shortcuts (computers only) */}
          {showKeyHints && (
            <Pressable accessibilityRole="button" accessibilityLabel="Keyboard shortcuts" hitSlop={6}
                       onPress={() => setShortcutsOpen(true)}
                       style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
              <Ionicons name="keypad-outline" size={22} color={colors.text} />
            </Pressable>
          )}
        </View>
      ),
    });
  }, [navigation, binder?.name, colors, saved, status.text, status.state, showKeyHints]);

  /* =====================================================================
     DRAWING THE SCREEN
     ===================================================================== */

  // Not using the binders: the shelf shows how to start. A binder that
  // isn't in the list (deleted, or from someone else's account): the shelf.
  if (!usingBinders || !binder) return <Redirect href="/binders" />;

  const menuCard = menuKey ? cards[menuKey] : undefined;
  const addingCard = addingTo ? cards[addingTo.key] : undefined;
  const removing = removingKey ? cards[removingKey] : undefined;
  const moving = movingKey ? cards[movingKey] : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {/* Search the cards in this binder (or, with its switch, the whole
          shelf) */}
      <View style={styles.top}>
        {/* The search box and the buttons under it. While cards are selected, the floating bar covers them (nothing moves). */}
        <View style={styles.searchArea}>
        <BinderSearch currentBinderId={binderId} onQuery={(text) => { setQuery(text); if (text) setHighlightKey(null); }} clearToken={clearToken} onPickHere={showHere} />
        {/* List / Grid, and the sort */}
        <ViewSwitch
          modes={['list', 'grid']}
          mode={mode} sort={sort} reversed={reversed}
          extras={(
            <>
              {/* Import cards into this binder, and download it (.CSV, .TXT or copy) */}
              <ToolButton icon="cloud-upload-outline" label={`Import cards into ${binder.name}`} onPress={() => setImporting(true)} />
              <ToolButton icon="qr-code-outline" label={`Share ${binder.name}`} onPress={() => setSharing(true)} />
              <ToolButton icon="download-outline" label={`Download ${binder.name}`} onPress={() => setDownloading(true)} />
            </>
          )}
        />
          {selection.selecting && (
            <SelectionCover>
              <SelectionBar
                count={selection.keys.size}
                options={MOVE_MANY}
                moveLabel="Move / Add"
                onMove={(where) => (where === 'deck' ? setAddingManyToDeck(true) : setMovingMany(where as 'binder' | 'list'))}
                onDelete={deletePicked}
                onCancel={selection.clear}
                deleteWords="They will be taken out of this binder."
              />
            </SelectionCover>
          )}
        </View>
      </View>

      {/* THE LIST OR GRID of cards. Tapping a card opens its menu. The red
          "+" floats over them in the corner. */}

      <View ref={listAreaRef} style={styles.listArea} collapsable={false}>
        <CardList
          entries={entries}
          flashKey={flashKey}
          // A card found with the search bar pulses
          pulseKey={highlightKey}
          onPulseEnd={() => setHighlightKey(null)}
          note={addedNote}
          mode={mode}
          width={contentWidth}
          // A tap opens the card's menu (or picks it, while cards are being picked); holding picks it
          onPick={(key) => (selection.selecting ? selection.toggle(key) : setMenuKey(key))}
          onLongPick={selection.press}
          selectedKeys={selection.keys}
          onCopies={onCopies}
          across={across}
          prices={prices}
          headerOf={headerOf}
          searchOf={searching ? baseEntries.length : undefined}
          empty={(
            <View style={styles.emptyList}>
              <Text style={[styles.dialogText, { color: colors.muted }]}>
                {searching ? `No cards in this binder match "${query.trim()}".` : 'No cards in this binder yet. Tap the red + to add some.'}
              </Text>
            </View>
          )}
        />
        <AddCardsButton onPress={addCards} />
        {/* A picture is being dragged over the cards: outline them */}
        {dropOver && <View pointerEvents="none" style={[styles.dropOutline, { borderColor: colors.accent }]} />}
      </View>

      {/* THE CARD SCREEN (tap a card): its picture (tap that to open the
          card in the Card Finder), how many copies, Open in Card Finder,
          Move and Remove, and the rules folded away (see CardScreen.tsx) */}
      {menuCard && menuKey && (
        <CardScreen
          card={menuCard}
          where={{ kind: 'binder', name: binderName(binderId) }}
          copies={{
            count: cardCount(menuCard), max: MAX_COPIES, lessLabel: 'One fewer copy',
            onLess: () => { if (changeCopies(menuKey, -1) === 0) setMenuKey(null); },
            onMore: () => changeCopies(menuKey, 1),
          }}
          onChange={(edit) => editCard(menuKey, edit)}
          onOpenFinder={() => { const key = menuKey; setMenuKey(null); router.push(searchLinkFor(binderId, key, menuCard) as never); }}
          onClose={() => setMenuKey(null)}
          actions={[
            { label: 'Move to another binder', short: 'Move', picture: BINDER_ICON, plus: true, onPress: () => { setMovingKey(menuKey); setMenuKey(null); } },
            { label: 'Move to a list', short: 'Move', picture: LIST_ICON, plus: true, onPress: () => { setAddingTo({ kind: 'list', key: menuKey }); setMenuKey(null); } },
            { label: 'Add to a deck', short: 'Add', picture: DECK_ICON, plus: true, onPress: () => { setAddingTo({ kind: 'deck', key: menuKey }); setMenuKey(null); } },
            { label: 'Remove from this binder', short: 'Delete', icon: 'trash-outline', kind: 'danger', onPress: () => { setRemovingKey(menuKey); setMenuKey(null); } },
          ]}
        />
      )}

      {/* "Remove card?": "No" comes first, the safe choice */}
      {removing && removingKey && (
        <PopupWindow
          title="Remove card?"
          onClose={() => setRemovingKey(null)}
          buttons={[
            { label: 'No', onPress: () => setRemovingKey(null), kind: 'secondary' },
            { label: 'Yes, remove', kind: 'danger', onPress: () => { removeCard(removingKey); setRemovingKey(null); } },
          ]}
        >
          <Text style={[styles.dialogText, { color: colors.text }]}>Remove "{removing.name}" from this binder?</Text>
        </PopupWindow>
      )}

      {/* "Move to a list": a list is for cards leaving your collection, so the copies moved are taken out of this binder */}
      {addingTo?.kind === 'list' && addingCard && (
        <AddToListDialog card={addingCard} move onCancel={() => setAddingTo(null)}
                         onDone={(note, amount) => { const key = addingTo.key; setAddingTo(null); takeMovedCardOut(key, note, amount); showMessage(note); }} />
      )}
      {/* "Add to a deck": a copy goes there, the card stays here */}
      {addingTo?.kind === 'deck' && addingCard && (
        <AddToDeckDialog cards={[addingCard]} onCancel={() => setAddingTo(null)}
                         onDone={(note) => { setAddingTo(null); announce(note); showMessage(note); }} />
      )}
      {/* "Add to a deck" for the selected cards: one copy of each goes there, and they all stay here */}
      {addingManyToDeck && (
        <AddToDeckDialog cards={[...selection.keys].map((key) => cards[key]).filter(Boolean)} onCancel={() => setAddingManyToDeck(false)}
                         onDone={(note) => { setAddingManyToDeck(false); selection.clear(); announce(note); showMessage(note); }} />
      )}

      {movingMany && (
        <MoveManyDialog
          kind={movingMany}
          cards={[...selection.keys].map((key) => cards[key]).filter(Boolean)}
          exceptId={binderId}
          onDone={movedManyOut}
          onCancel={() => setMovingMany(null)}
        />
      )}

      {moving && movingKey && (
        <MoveCardDialog
          binderId={binderId}
          card={moving}
          onMoved={(note, amount) => takeMovedCardOut(movingKey, note, amount)}
          onCancel={() => setMovingKey(null)}
        />
      )}

      {/* The upload button: a pasted list or a file, added to this binder's
          first empty pockets */}
      {importing && (
        <ImportCardsDialog
          title="Import cards"
          run={importCards}
          onCancel={() => setImporting(false)}
          onDone={(summary: ImportSummary) => {
            setImporting(false);
            // Cards that couldn't be found are listed, just for information
            if (summary.notFound.length > 0) showMessage('Import finished', summaryText(summary));
            else { savedNote.current = `✓ ${summaryText(summary)}`; announce(summaryText(summary)); }
          }}
        />
      )}

      {/* The download button: a .CSV file, a .TXT file, or copy the list */}
      {/* The share button: a QR code that lets someone look at this binder */}
      {sharing && <ShareDialog kind="binder" id={binderId} name={binder.name} onClose={() => setSharing(false)} />}

      {downloading && (
        <DownloadDialog title="Download this binder" csv={() => downloadBinderCsv(binderId)} text={() => downloadBinderText(binderId)} copy={() => copyBinderText(binderId)}
                        onClose={() => setDownloading(false)}
                        onCopied={() => announce('List copied to the clipboard.')} />
      )}

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} shortcuts={binderShortcuts} />
    </View>
  );
}

// The screen's look
const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: 16, paddingTop: 10, gap: 4, zIndex: 10 },
  // The search box with the buttons under it (the floating selection bar is laid over this)
  searchArea: { gap: 4, ...TOP_SEARCH_PLACE },
  headerButtons: { flexDirection: 'row', alignItems: 'center' },
  // The binder's name and its check mark, side by side
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  headerName: { fontSize: 17, fontWeight: '700', flexShrink: 1 },
  headerButton: { paddingHorizontal: 5 },
  pressed: { opacity: 0.5 },
  listArea: { flex: 1 },
  dropOutline: { position: 'absolute', top: 4, left: 8, right: 8, bottom: 4, borderWidth: 2, borderStyle: 'dashed', borderRadius: 12, zIndex: 25 },
  emptyList: { alignItems: 'center', gap: 12, paddingTop: 40, paddingHorizontal: 24 },
  dialogText: { fontSize: 16, lineHeight: 22 },
});
