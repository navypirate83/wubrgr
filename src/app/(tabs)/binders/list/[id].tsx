/* =====================================================================
   ONE LIST (/binders/list/<id>)
   A list's cards, shown the way an opened binder shows its cards: as a
   LIST (picture, name, set and number, "− 3 +" copies bar, price) or a GRID
   of card pictures (zoomable on the website), with the same sort menu,
   rainbow border on foils, prices and total, and red "+" as a binder (see
   components/binder/CardList.tsx, ViewSwitch.tsx and AddCardsButton.tsx).
   The view chosen is
   remembered separately for a phone-sized window and a wide one, and the
   sort is the binders' (see lib/binderView.ts).
   Above the cards: a search box that narrows them to the cards whose name
   or type line matches what's typed.
   Touching a card: tap it for its window: a big picture, how many
   copies (− and +), "Open in Card Finder", "Move to a binder" (pick a
   binder from the list that pops up: the card goes into that binder
   and leaves the list) and "Delete from list" (it
   asks first). The red "+" opens the Card Finder; its "+" there puts the
   card shown into this list and comes back here.
   (The screen as it was before this look, with each card's casting cost
   and type line in its row, is described in the project's notes: it was
   reworked on 2026-11-12.)
   THE HEADER, like a binder's: the list's name with a check mark beside
   it (green when everything is saved, red while it isn't: tap it to see
   which), then the download button (the list as a .csv file) and Help.
   Saving works like a binder's: every change is kept on this device
   straight away, then saved to Google Drive a moment later (when signed
   in). Rename the list on the Lists page.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import EmptyState from '@/components/EmptyState';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import SearchField, { TOP_SEARCH_PLACE } from '@/components/SearchField';
import Button from '@/components/Button';
import PopupWindow from '@/components/PopupWindow';
import MoveCardDialog from '@/components/binder/MoveCardDialog';
import CardList2, { type CardEntry } from '@/components/binder/CardList';
import SelectionBar, { SelectionCover } from '@/components/binder/SelectionBar';
import MoveManyDialog from '@/components/binder/MoveManyDialog';
import AddToDeckDialog from '@/components/binder/AddToDeckDialog';
import { useCardSelection } from '@/hooks/useCardSelection';
import ViewSwitch, { ToolButton } from '@/components/binder/ViewSwitch';
import ShareDialog from '@/components/share/ShareDialog';
import AddCardsButton from '@/components/binder/AddCardsButton';
import CardScreen, { BINDER_ICON } from '@/components/binder/CardScreen';
import ShelfSwitch from '@/components/binders/ShelfSwitch';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { cardsAcross, chooseListSort, chooseListThen, listSort, listSortReversed, listThen, listViewMode, onBinderViewChange, onCardsAcrossChange, setListViewMode, sortHeadersOn } from '@/lib/binderView';
import { headerFor, parseThen, sortEntries } from '@/lib/binderSort';
import { neighbourKeys } from '@/lib/cardNeighbours';
import { useCardAreaDrop } from '@/hooks/useCardAreaDrop';
import { binderCardFrom, lookupFromDrop } from '@/lib/cardDrop';
import { costAndType, isDoubleSided } from '@/lib/cards';
import { loadOneCard } from '@/lib/scryfall';
import { bestMatch, isSearching, makeNameFilter } from '@/lib/nameFilter';
import { finishParam } from '@/lib/cardDetails';
import { addCardToList, fillListDetails, findList, removeCardFromList, setListCardCount, updateListCard, type CardList, type ListCard } from '@/lib/listStorage';
import { DriveError, isSignedIn, signInWithGoogle, syncList } from '@/lib/googleDrive';
import { MAX_COPIES, cardCount, cardCountText, isLocalMode, sameEntry } from '@/lib/binderStorage';
import { copyListText, downloadListCsv, downloadListText } from '@/lib/binderDownload';
import ImportCardsDialog from '@/components/ImportCardsDialog';
import DownloadDialog from '@/components/DownloadDialog';
import { importIntoList } from '@/lib/collectionImport';
import { summaryText, type ImportSummary } from '@/lib/deckImportRun';
import { RequestError, pictureSource } from '@/lib/http';
import { askYesNo, showMessage } from '@/lib/dialogs';
import SymbolText from '@/components/SymbolText';

// Saving to Drive: wait this long after a change (so quick changes go
// together in one save), and this long before trying a failed save again
const DRIVE_SAVE_DELAY_MS = 1200;
const DRIVE_RETRY_MS = 30000;

// The Card Finder's address for a card in this list: that exact
// printing (side, language, foil), and which list it came from (so the
// Card Finder's back arrow and "+" lead back here)
function finderLinkFor(listId: string, card?: ListCard): string {
  const params = new URLSearchParams();
  if (card) {
    params.set('set', card.set);
    params.set('number', card.number);
    if (card.face === 1) params.set('face', 'back');
    if (card.lang) params.set('lang', card.lang);
    const finish = finishParam(card);
    if (finish) params.set('foil', finish);
  }
  params.set('list', listId);
  return `/search?${params}`;
}

// What "Move / Add" offers for several selected cards (each opens its own list to choose from). A binder or
// another list takes the cards off this list; a deck only gets a copy.
const MOVE_MANY = [
  { id: 'binder', label: 'Move to a binder', hint: 'They leave this list' },
  { id: 'list', label: 'Move to a list', hint: 'They leave this list' },
  { id: 'deck', label: 'Add to a deck', hint: 'They stay on this list' },
];

export default function ListScreen() {
  const colors = useColors();
  const navigation = useNavigation();
  const { announce } = useAnnouncer();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  // The list (this device's copy), and what's typed in the search box
  const [list, setList] = useState<CardList | undefined>(() => findList(id));
  const [filter, setFilter] = useState('');
  // The held card's window (its spot in the list), and the card being
  // moved to a binder (the pop-up list of binders)
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const [movingIndex, setMovingIndex] = useState<number | null>(null);
  // Picking several cards (a long press), and the pop-up for moving them all to a binder
  const selection = useCardSelection();
  const [movingMany, setMovingMany] = useState<'binder' | 'list' | null>(null);
  // "Add to a deck" for the selected cards: is its window open?
  const [addingManyToDeck, setAddingManyToDeck] = useState(false);
  // The import window (the upload button) and the download window (the download button)
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Is the Share (QR code) window open?
  const [sharing, setSharing] = useState(false);

  /* ----- Saving (the same as a binder: see binders/[id].tsx) ----- */

  // The save state: 'saved', 'saving', 'error' or 'signed-out', with
  // what to say when the check mark is tapped
  const [status, setStatus] = useState<{ state: string; text: string }>({ state: '', text: '' });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Bring this list up to date with Google Drive now (or, used on this
  // device only, it's already saved)
  async function sync() {
    clearTimeout(saveTimer.current);
    if (isLocalMode()) { setStatus({ state: 'saved', text: 'Saved on this device.' }); return; }
    if (!isSignedIn()) { setStatus({ state: 'signed-out', text: 'Not saved yet.' }); return; }
    setStatus({ state: 'saving', text: 'Saving…' });
    try {
      await syncList(id);
      setList(findList(id));
      setStatus({ state: 'saved', text: 'Saved.' });
    } catch (err) {
      if (err instanceof DriveError && err.signedOut) {
        setStatus({ state: 'signed-out', text: 'Not saved yet.' });
        return;
      }
      // No internet, or a Drive problem: the change is safe on this
      // device, so say so, and try again in a while
      setStatus({ state: 'error', text: err instanceof RequestError && err.offline
        ? 'Offline: changes are kept on this device.'
        : 'Couldn\'t save yet: will try again.' });
      saveTimer.current = setTimeout(() => syncRef.current(), DRIVE_RETRY_MS);
    }
  }
  // The newest sync, for timers set earlier
  const syncRef = useRef(sync);
  syncRef.current = sync;

  // After a change: show it, then save to Drive in a moment
  function changed() {
    setList(findList(id));
    if (isLocalMode()) { sync(); return; }
    setStatus({ state: 'saving', text: 'Saving…' });
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => syncRef.current(), DRIVE_SAVE_DELAY_MS);
  }

  // Every time this page comes into view (a card may just have been
  // added in the Card Finder): read the list, and bring it up to date
  useFocusEffect(useCallback(() => {
    setList(findList(id));
    syncRef.current();
  }, [id]));
  // Stop a waiting save when the page closes
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  // Tapping the check mark says what it means: saved (and where), or why
  // not. Signed out of Google: offer to connect again.
  async function explainStatus() {
    if (status.state === 'signed-out') {
      const yes = await askYesNo('Not saved yet',
        'Your sign-in has run out. Your changes are kept on this device until you sign in again.',
        'Sign in', 'Not now');
      if (!yes) return;
      try {
        await signInWithGoogle();
        sync();
      } catch (err) {
        showMessage('Couldn\'t sign in', (err as Error).message);
      }
      return;
    }
    if (status.state === 'saved') showMessage('Saved', status.text);
    else showMessage('Not saved yet', status.text || 'Saving…');
  }

  /* ----- The header: the name and its check mark, download, Help ----- */

  const saved = status.state === 'saved';
  useLayoutEffect(() => {
    navigation.setOptions({
      title: list?.name ?? 'List',
      // The name, then the check mark (green: saved; red: not yet)
      headerTitle: () => (
        <View style={styles.headerTitle}>
          <SymbolText style={[styles.headerName, { color: colors.text }]} numberOfLines={1}>{list?.name ?? 'List'}</SymbolText>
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
          <ShelfSwitch current="lists" />
        </View>
      ),
    });
  }, [navigation, list?.name, colors, saved, status.text, status.state]);

  /* ----- The cards as the list and grid show them ----- */

  // How the cards are shown (a list or a grid), the sort, and the grid's zoom
  const mode = useSyncExternalStore(onBinderViewChange, listViewMode, listViewMode);
  const sort = useSyncExternalStore(onBinderViewChange, listSort, listSort);
  const reversed = useSyncExternalStore(onBinderViewChange, listSortReversed, listSortReversed);
  // The "then by" sort: puts cards the sort above can't tell apart in order
  const thenSaved = useSyncExternalStore(onBinderViewChange, listThen, listThen);
  const then = useMemo(() => parseThen(thenSaved), [thenSaved]);
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  const contentWidth = useContentWidth();

  // Every card, each with its "key": its spot in the whole list (0 is the
  // first), as text
  const allEntries = useMemo<CardEntry[]>(
    () => (list?.cards ?? []).map((card, index) => ({ key: String(index), card })),
    [list],
  );
  // The cards to show: all of them, or, as you type, those whose name
  // matches (a forgiving search, so small typos and spacing don't matter) or
  // whose type line contains what's typed
  const searching = isSearching(filter);
  const nameFilter = useMemo(() => makeNameFilter(allEntries, (entry) => entry.card.name), [allEntries]);
  const baseEntries = useMemo<CardEntry[]>(() => {
    if (!searching) return allEntries;
    const byName = new Set(nameFilter(filter).map((entry) => entry.key));
    const typed = filter.trim().toLowerCase();
    return allEntries.filter((entry) => byName.has(entry.key) || (entry.card as ListCard).typeLine.toLowerCase().includes(typed));
  }, [searching, nameFilter, filter, allEntries]);
  // What the cards are worth, and their details from Scryfall (for sorting
  // by something a card doesn't have saved yet). Looked up for the whole
  // list, so typing in the search box doesn't start a new lookup each time.
  const prices = useBinderPrices(allEntries);
  const entries = useMemo<CardEntry[]>(
    () => sortEntries(baseEntries, sort, reversed, { printings: prices.printings, prices: prices.eachByKey, currency: prices.currency, slot: prices.slot }, then),
    [baseEntries, sort, reversed, then, prices.printings, prices.eachByKey],
  );
  // Return in the search box: empty it, so every card shows again, then
  // scroll to the best match and make it pulse
  const [pulseKey, setPulseKey] = useState<string | null>(null);
  function goToFound() {
    const found = bestMatch(entries, (entry) => entry.card.name, filter);
    if (!found) return;
    setFilter('');
    setPulseKey(found.key);
  }
  // Which group each card falls under for the sort in use (A, B, C ...; a
  // color; a type; a set; a mana value), so the list can put a header bar
  // between the groups
  // (None at all if they're turned off in Settings.)
  const headersOn = useSyncExternalStore(onBinderViewChange, sortHeadersOn, sortHeadersOn);
  const headerOf = useCallback(
    (entry: CardEntry) => (headersOn ? headerFor(entry, sort, { printings: prices.printings }) : null),
    [headersOn, sort, prices.printings],
  );
  // Once the lookup arrives, save the missing details with the cards (once:
  // after that they have them, so there's nothing left to fill in)
  useEffect(() => {
    if (prices.fresh && fillListDetails(id, prices.fresh.printings, prices.fresh.book)) changed();
  }, [prices.fresh, list]);

  /* ----- The card's window ----- */

  const menuCard = menuIndex !== null ? list?.cards[menuIndex] : undefined;
  // The cards on either side of the open one, in the order showing (for swiping in its window)
  const around = neighbourKeys(entries, menuIndex === null ? null : String(menuIndex));
  const movingCard = movingIndex !== null ? list?.cards[movingIndex] : undefined;

  // "Delete from list": ask, then take the card out
  async function confirmDelete(index: number) {
    const card = list!.cards[index];
    setMenuIndex(null);
    const yes = await askYesNo(`Delete ${card.name}?`, `Take it out of ${list!.name}.`, 'Yes, delete', 'No');
    if (!yes) return;
    removeCardFromList(id, index);
    changed();
  }

  // One more or one fewer copy of the card at this spot. "−" on the last
  // copy is a delete (it asks first).
  function changeCopies(index: number, step: number) {
    const card = list?.cards[index];
    if (!card) return;
    const count = cardCount(card);
    if (step < 0 && count === 1) { confirmDelete(index); return; }
    const now = Math.min(MAX_COPIES, count + step);
    if (now === count) return;
    setListCardCount(id, index, now);
    changed();
    announce(`${now} ${now === 1 ? 'copy' : 'copies'} of ${card.name}.`);
  }
  // A version that never changes between redraws, for the rows
  const copiesRef = useRef(changeCopies);
  copiesRef.current = changeCopies;
  const onCopies = useCallback((key: string, step: number) => copiesRef.current(Number(key), step), []);

  /* ----- Dropping a picture from another website (computers) ----- */

  // Let go anywhere over the cards and the card is added: one more copy if
  // that exact printing is already in the list, otherwise at the end of the
  // list. The view shows it wherever the sort in use puts it, scrolls to it,
  // and highlights it for a moment.
  const listAreaRef = useRef<ComponentRef<typeof View>>(null);
  const [dropOver, setDropOver] = useState(false);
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
      const print = await loadOneCard(lookup.path);
      const face = isDoubleSided(print) ? lookup.face : 0;
      const card: ListCard = { ...binderCardFrom(print, lookup.face), ...costAndType(print, face) };
      const current = findList(id);
      if (!current) return;
      const index = current.cards.findIndex((existing) => sameEntry(existing, card));
      let key: string;
      if (index >= 0) {
        const have = cardCount(current.cards[index]);
        if (have >= MAX_COPIES) throw new Error(`You already have ${MAX_COPIES} copies of ${card.name}.`);
        setListCardCount(id, index, have + 1);
        key = String(index);
      } else {
        addCardToList(id, card);
        key = String(current.cards.length);
      }
      changed();
      flash(key, `✓ Added ${card.name}${index >= 0 ? ' (one more copy)' : ''}`);
      announce(`Added ${card.name}${index >= 0 ? ', one more copy' : ''}.`);
    } catch (err) {
      setStatus({ state: 'error', text: (err as Error).message });
    }
  }

  // "Move to a binder": close this window, then open the list of binders.
  // (iPhones can't open one pop-up while another is still fading away,
  // so there it waits a moment.)
  function moveToBinder(index: number) {
    setMenuIndex(null);
    setTimeout(() => setMovingIndex(index), Platform.OS === 'ios' ? 350 : 0);
  }

  // The card is safely in the binder: take it out of the list. If only SOME of its copies were
  // moved ("amount"), the rest stay on the list, with the count lowered; only a move of all
  // the copies removes the card from the list.
  function movedToBinder(note: string, amount: number) {
    const have = movingIndex === null ? 0 : cardCount(list?.cards[movingIndex] as ListCard);
    const saved = movingIndex === null || (amount < have ? setListCardCount(id, movingIndex, have - amount) : removeCardFromList(id, movingIndex));
    setMovingIndex(null);
    // The list wouldn't save: the card is in the binder AND still on the list, so say so plainly
    if (!saved) { showMessage("Couldn't finish the move", "The card was added to the binder, but saving isn't working on this device, so it could not be taken off this list. It is in both places now."); return; }
    announce(note.replace('✓ ', ''));
    changed();
  }

  // The selected cards' spots in the list, and the cards themselves
  const pickedSpots = [...selection.keys].map(Number).filter((i) => list?.cards[i]);

  // Delete every selected card (the bar has already asked). From the last spot to the first, so the others don't shift.
  function deletePicked() {
    for (const spot of [...pickedSpots].sort((a, b) => b - a)) removeCardFromList(id, spot);
    announce(`Deleted ${pickedSpots.length} cards.`);
    selection.clear();
    changed();
  }

  // The selected cards are safely in a binder: take them off the list
  function movedManyToBinder(note: string) {
    let saved = true;
    for (const spot of [...pickedSpots].sort((a, b) => b - a)) saved = removeCardFromList(id, spot) && saved;
    setMovingMany(null);
    selection.clear();
    changed();
    // The list wouldn't save: the cards are in the other place AND still on the list, so say so plainly
    if (!saved) { showMessage("Couldn't finish the move", "The cards were added to the other place, but saving isn't working on this device, so they could not all be taken off this list. Some are in both places now."); return; }
    announce(note);
  }

  // A list that doesn't exist (deleted, or a broken link): back to the lists
  if (!list) return <Redirect href={'/binders/lists' as never} />;

  return (
    // The keyboard pushes everything up instead of covering the search box
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                          keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      {/* The search box, and the List / Grid switch with the sort */}
      <View style={styles.top}>
        <View style={styles.searchArea}>
        <SearchField
          accessibilityLabel="Search this list"
          placeholder="Search this list…"
          value={filter}
          onChangeText={(value) => { setFilter(value); setPulseKey(null); }}
          onSubmitEditing={goToFound}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        <ViewSwitch
          mode={mode} sort={sort} reversed={reversed} onSort={chooseListSort} then={then} onThen={chooseListThen} modes={['list', 'grid']} onView={setListViewMode}
          extras={(
            // Import cards into this list, and download the list (.CSV, .TXT or copy)
            <>
              <ToolButton icon="cloud-upload-outline" label={`Import cards into ${list.name}`} onPress={() => setImporting(true)} />
              <ToolButton icon="qr-code-outline" label={`Share ${list.name}`} onPress={() => setSharing(true)} />
              <ToolButton icon="download-outline" label={`Download ${list.name}`} onPress={() => setDownloading(true)} />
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
              deleteWords={`They will be taken out of ${list.name}.`}
            />
            </SelectionCover>
          )}
        </View>
      </View>


      {/* THE CARDS, with the red "+" floating over them in the corner */}
      <View ref={listAreaRef} style={styles.listArea} collapsable={false}>
        <CardList2
          entries={entries}
          flashKey={flashKey}
          pulseKey={pulseKey}
          onPulseEnd={() => setPulseKey(null)}
          note={addedNote}
          mode={mode}
          width={contentWidth}
          onPick={(key) => { if (selection.selecting) selection.toggle(key); else setMenuIndex(Number(key)); }}
          onLongPick={selection.press}
          selectedKeys={selection.keys}
          onCopies={onCopies}
          across={across}
          prices={prices}
          headerOf={headerOf}
          searchOf={searching ? allEntries.length : undefined}
          // No cards (or none matching the search): the shared panel, not a blank page
          empty={list.cards.length ? (
            <EmptyState icon="search" title="No cards match" text={`None of the ${cardCountText(list.cards.length)} match "${filter.trim()}".`}
                        actionLabel="Clear search" onAction={() => { setFilter(''); setPulseKey(null); }} />
          ) : (
            <EmptyState icon="list-outline" title="No cards yet" text="Tap the red + to find one." />
          )}
        />
        <AddCardsButton onPress={() => router.push(finderLinkFor(id) as never)} />
        {/* A picture is being dragged over the cards: outline them */}
        {dropOver && <View pointerEvents="none" style={[styles.dropOutline, { borderColor: colors.accent }]} />}
      </View>

      {/* THE CARD SCREEN: its picture (tap it to open the card in the Card
          Finder), how many copies, Open in Card Finder, then Move to a binder
          and Delete from list, and the rules folded away (see CardScreen.tsx) */}
      {menuCard && menuIndex !== null && (
        <CardScreen
          card={menuCard}
          where={{ kind: 'list', name: list?.name ?? '' }}
          copies={{
            count: cardCount(menuCard), max: MAX_COPIES,
            lessLabel: cardCount(menuCard) > 1 ? 'One fewer copy' : 'Delete from list',
            onLess: () => changeCopies(menuIndex, -1),
            onMore: () => changeCopies(menuIndex, 1),
          }}
          onChange={(edit) => { updateListCard(id, menuIndex, edit); changed(); }}
          onOpenFinder={() => { const card = menuCard; setMenuIndex(null); router.push(finderLinkFor(id, card) as never); }}
          onClose={() => setMenuIndex(null)}
          onNext={around.next !== undefined ? () => setMenuIndex(Number(around.next)) : undefined}
          onPrev={around.prev !== undefined ? () => setMenuIndex(Number(around.prev)) : undefined}
          actions={[
            { label: 'Move to a binder', short: 'Move', picture: BINDER_ICON, plus: true, onPress: () => moveToBinder(menuIndex) },
            { label: 'Delete from list', short: 'Delete', icon: 'trash-outline', kind: 'danger', onPress: () => confirmDelete(menuIndex) },
          ]}
        />
      )}

      {/* "Move to a binder": the pop-up list of binders (the same one a
          binder's cards use, with every binder in it). The list's own
          extra details (cost and type) aren't part of a binder card. */}
      {movingCard && (
        <MoveCardDialog
          binderId=""
          card={(({ manaCost: _cost, typeLine: _type, ...binderCard }) => binderCard)(movingCard)}
          onMoved={(note, amount) => movedToBinder(note, amount)}
          onCancel={() => setMovingIndex(null)}
        />
      )}

      {/* "Add to a deck" with several cards selected: one copy of each goes to the deck, and they all stay on this list */}
      {addingManyToDeck && list && (
        <AddToDeckDialog cards={pickedSpots.map((i) => list.cards[i])} onCancel={() => setAddingManyToDeck(false)}
                         onDone={(note) => { setAddingManyToDeck(false); selection.clear(); announce(note); showMessage(note); }} />
      )}

      {/* "Move to a binder" or "Move to a list" with several cards selected: the pop-up list of binders or lists */}
      {movingMany && list && (
        <MoveManyDialog
          kind={movingMany}
          exceptId={id}
          cards={pickedSpots.map((i) => (({ manaCost: _cost, typeLine: _type, ...binderCard }) => binderCard)(list.cards[i]))}
          onDone={movedManyToBinder}
          onCancel={() => setMovingMany(null)}
        />
      )}

      {/* The upload button: a pasted list or a file, added to this list */}
      {importing && (
        <ImportCardsDialog
          title="Import cards"
          run={(imported) => importIntoList(id, imported)}
          onCancel={() => setImporting(false)}
          onDone={(summary: ImportSummary) => {
            setImporting(false);
            changed();
            // Cards that couldn't be found are listed, just for information
            if (summary.notFound.length > 0) showMessage('Import finished', summaryText(summary));
            else { flash('none', summaryText(summary)); announce(summaryText(summary)); }
          }}
        />
      )}

      {/* The download button: a .CSV file, a .TXT file, or copy the list */}
      {/* The share button: a QR code that lets someone look at this list */}
      {sharing && <ShareDialog kind="list" id={id} name={list.name} onClose={() => setSharing(false)} />}

      {downloading && (
        <DownloadDialog title="Download this list" csv={() => downloadListCsv(id)} text={() => downloadListText(id)} copy={() => copyListText(id)}
                        onClose={() => setDownloading(false)}
                        onCopied={() => { flash('none', 'List copied.'); announce('List copied to the clipboard.'); }} />
      )}
    </KeyboardAvoidingView>
  );
}

// The page's look: the search box and switch at the top, the cards filling
// the rest
const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, gap: 8, zIndex: 10 },
  // The search box with the buttons under it (the floating selection bar is laid over this)
  searchArea: { gap: 8, ...TOP_SEARCH_PLACE },
  listArea: { flex: 1 },
  dropOutline: { position: 'absolute', top: 4, left: 8, right: 8, bottom: 4, borderWidth: 2, borderStyle: 'dashed', borderRadius: ROUND.medium, zIndex: 25 },
  // The header: the name and its check mark side by side, and the buttons
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  headerName: { fontSize: FONT.heading, fontWeight: '700', flexShrink: 1 },
  headerButtons: { flexDirection: 'row', alignItems: 'center' },
  headerButton: { paddingHorizontal: 5 },
  pressed: { opacity: 0.5 },
  // The card's window: a big picture, the copies, then the buttons
  menuPicture: { width: '100%', height: 260 },
});
