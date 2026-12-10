/* =====================================================================
   LISTS (/binders/lists)
   The other side of The Shelf tab: your card lists (a want list, cards
   to trade, upgrades for a deck...). From top to bottom: the Binders /
   Lists switch (here the Lists button is faded, and the Binders one goes
   back to the shelf), the search bar (it searches your lists' names),
   your lists as closed spiral notebooks (see ClosedNotebook.tsx), laid out
   like the binders, and a message line (only when something went wrong). A
   red "+" in the corner opens the New list window (a name, and optionally
   cards to import).
   - the Sort button (under the search bar) puts the lists in order: name (the
     start), recently opened, newest, value, most cards or cover symbol, the
     same choices as the binders (see shelfSort.ts).
   Under each notebook: how many cards it has and what they're worth.
   - tap a notebook to open the list
   - press and HOLD one to pick it (Ctrl+click with a mouse): a bar at the
     top has Edit (name, symbol, color), Reset value, Delete and a cross
   - pull the page DOWN to load the lists again (from Google Drive, when
     signed in)
   Lists are saved like binders: in Google Drive when signed in, or on
   this device only (see listStorage.ts and googleDrive.ts). With no
   lists yet, the page says so, with a picture of a notebook.
   ===================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { useSyncStatus } from '@/hooks/useSyncStatus';
import AccountNotLoaded from '@/components/AccountNotLoaded';
import { emptyPageKind } from '@/lib/syncStatus';
import { useAccount } from '@/hooks/useAccount';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useShelfPicking } from '@/hooks/useShelfPicking';
import { freeCopyName } from '@/lib/shelfCopy';
import ListSearch from '@/components/lists/ListSearch';
import ClosedNotebook from '@/components/lists/ClosedNotebook';
import { STORE_ICONS } from '@/components/settings/PriceStorePicker';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { useSettings } from '@/hooks/useSettings';
import { HOLD_TO_PICK_MS, SHELF_MAX_WIDTH, SHELF_PADDING, shelfSizes } from '@/lib/shelfLayout';
import ShelfSelectionBar from '@/components/binders/ShelfSelectionBar';
import ShareDialog from '@/components/share/ShareDialog';
import ShareBadge from '@/components/share/ShareBadge';
import { useShares } from '@/hooks/useShares';
import { sharedSince, sharesVersion } from '@/lib/shares';
import { isCtrlClick } from '@/lib/ctrlClick';
import { cardsOnLists, resetLists } from '@/lib/resetValue';
import {
  addListToDevice, editList, forgetList, loadLists, type CardList,
} from '@/lib/listStorage';
import { ShelfSortBar, useShelfSort } from '@/components/ShelfSort';
import { sortShelf } from '@/lib/shelfSort';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { formatPrice } from '@/lib/prices';
import { markOpened, stampsFor } from '@/lib/shelfStamps';
import { DriveError, createListFile, syncList, trashListFile } from '@/lib/googleDrive';
import { reconcileWithDrive } from '@/lib/driveSync';
import { cardCountText } from '@/lib/binderStorage';
import { askYesNo, showMessage } from '@/lib/dialogs';
import NewListDialog from '@/components/lists/NewListDialog';
import ListPropertiesDialog from '@/components/lists/ListPropertiesDialog';
import type { ListLook } from '@/lib/listLook';
import RoundAddButton, { ADD_BUTTON_ROOM } from '@/components/RoundAddButton';
import { cardsForCollection } from '@/lib/collectionImport';
import { readImportSource, summaryText } from '@/lib/deckImportRun';
import { hapticTap } from '@/lib/haptics';
import { RADIUS } from '@/theme/colors';

// Opening a list: its page slides in over this one
function openList(id: string) {
  markOpened(id);
  router.push(`/binders/list/${encodeURIComponent(id)}` as never);
}

export default function ListsScreen() {
  const colors = useColors();
  const { usingBinders, localMode } = useAccount();
  // The lists (this device's copy to start, then Drive's once loaded),
  // the message line (red: something went wrong), whether a new list is
  // being made, and whether the page is being pulled down to load again
  const [lists, setLists] = useState<CardList[]>(loadLists);
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The list whose properties window is open (its id), or null
  const [editingId, setEditingId] = useState<string | null>(null);
  // The list whose Share window is open, and which lists are shared (they get a badge)
  const [sharingId, setSharingId] = useState<string | null>(null);
  const isShared = useShares('list');
  // Lists picked (the Select button, then a tap on each; or by holding a finger on one, or Ctrl+click on a computer): their ids.
  // While picking, a tap picks or un-picks a list instead of opening it, and a floating bar at the top has
  // Edit, Copy, Share, Reset and Delete (the same bar as the Binders and Decks pages).
  const [selected, setSelected] = useState<string[]>([]);
  // How tall the search box is (measured), for the floating bar to cover
  const [coverH, setCoverH] = useState(44);
  const toggleSelected = (id: string) => setSelected((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  // Picking mode: on while anything is picked, or after the Select button is tapped (see hooks/useShelfPicking.ts)
  const { picking, toggle: toggleSelectMode, stop: stopPicking } = useShelfPicking(selected, setSelected);
  // On a computer, the Esc key drops the picked lists (as it does for binders)
  useEscapeKey(picking, stopPicking);

  // Something went wrong talking to Google Drive: say what, in plain words
  function problem(err: unknown, what: string) {
    setMessage(err instanceof DriveError && err.signedOut
      ? 'You have been signed out. Log in again from the Home tab.'
      : `${what} ${(err as Error).message}`);
  }

  // Load the lists again: this device's copy first, then compare with
  // Google Drive (see lib/driveSync.ts). If they differ, a window asks
  // which way to sync; no list on this device is removed unless the
  // person chooses "Drive to phone". "fromUser" is true when pulling the
  // page down, which asks again after a "Not now".
  const reload = useCallback(async (fromUser = false) => {
    setLists(loadLists());
    if (localMode) return;
    try {
      await reconcileWithDrive({ fromUser });
      setLists(loadLists());
      setMessage('');
    } catch (err) {
      problem(err, 'Couldn\'t load your lists.');
    }
  }, [localMode]);

  // Every time this page comes into view (a list's cards may have changed)
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  // Pulling the page down: load again, with the spinning wheel showing
  async function refresh() {
    setRefreshing(true);
    await reload(true);
    setRefreshing(false);
  }

  // "Create list" in the New list window: make the list (in Drive when signed in), with the imported
  // cards in it if any were given. An imported list is opened, and cards that couldn't be found are
  // listed. If it fails, the window stays open so nothing typed or pasted is lost.
  const [making, setMaking] = useState(false);
  async function create(name: string, look: ListLook, source?: string) {
    setAdding(true);
    try {
      const found = source ? await cardsForCollection(await readImportSource(source)) : null;
      const file = await createListFile(name, found?.cards ?? []);
      addListToDevice(file.id, name, found?.cards ?? [], look);
      setMaking(false);
      setLists(loadLists());
      setMessage('');
      if (found) {
        const copies = found.cards.reduce((sum, card) => sum + (card.count ?? 1), 0);
        if (found.notFound.length > 0) showMessage('Import finished', summaryText({ copies, notFound: found.notFound }));
        openList(file.id);
      }
    } catch (err) {
      showMessage(source ? 'Couldn\'t import that' : 'Couldn\'t make the list', (err as Error).message);
    }
    setAdding(false);
  }

  // "Save" in the List properties window: keep the new name and look here, then in Drive
  async function saveProperties(changes: { name: string } & ListLook) {
    const id = editingId;
    if (!id) return;
    setEditingId(null);
    editList(id, changes);
    setLists(loadLists());
    try {
      await syncList(id);
    } catch (err) {
      problem(err, 'Couldn\'t save the changes.');
    }
  }

  // "Copy" for the picked lists: each copy has the same cards, symbol and color, a name with a number added
  // (like "Wishlist (1)"), and goes at the end of the page
  async function copyPicked(ids: string[]) {
    const originals = loadLists().filter((l) => ids.includes(l.id));
    if (originals.length === 0) return;
    setAdding(true);
    try {
      for (const original of originals) {
        // The lists as they are now, so each copy's number is free
        const name = freeCopyName(original.name, loadLists().map((l) => l.name), 100);
        const file = await createListFile(name, original.cards);
        addListToDevice(file.id, name, original.cards, original);
      }
    } catch (err) {
      problem(err, "Couldn't copy the lists.");
    }
    setLists(loadLists());
    setAdding(false);
  }

  // "Delete" for the picked lists: ask once, then move each one's file to the Drive trash (when signed in) and forget it here
  async function deletePicked(ids: string[]) {
    const doomed = loadLists().filter((l) => ids.includes(l.id));
    if (doomed.length === 0) return;
    const yes = await askYesNo(
      doomed.length === 1 ? `Delete ${doomed[0].name}?` : `Delete these ${doomed.length} lists?`,
      `${doomed.map((l) => l.name).join(', ')}: ${cardCountText(doomed.reduce((sum, l) => sum + l.cards.length, 0))} in all. This can't be undone.`,
      'Yes, delete', 'No');
    if (!yes) return;
    try {
      for (const list of doomed) {
        await trashListFile(list.id);
        forgetList(list.id);
      }
    } catch (err) {
      problem(err, "Couldn't delete the lists.");
    }
    setLists(loadLists());
  }

  // "Reset value" for the picked lists: ask first, then every card's added price becomes today's price
  async function resetPicked(ids: string[]) {
    const chosen = loadLists().filter((l) => ids.includes(l.id));
    if (chosen.length === 0) return;
    const cards = cardsOnLists(chosen.map((l) => l.id));
    const what = chosen.length === 1 ? chosen[0].name : `${chosen.length} lists`;
    const yes = await askYesNo(
      `Reset the value of ${cards} ${cards === 1 ? 'card' : 'cards'} in ${what}?`,
      "Each card's added price becomes today's price, and the % changes start again from 0. This can't be undone.",
      'Yes, reset', 'No');
    if (!yes) return;
    setAdding(true);
    try {
      const { reset, skipped } = await resetLists(chosen.map((l) => l.id));
      setLists(loadLists());
      showMessage('Value reset', `Reset the value of ${reset} ${reset === 1 ? 'card' : 'cards'} in ${what}${skipped > 0 ? ` (${skipped} had no price today and kept their old one)` : ''}.`);
    } catch (err) {
      problem(err, "Couldn't reset the value.");
    }
    setAdding(false);
  }

  // With no lists: are there really none, or is the account still on its way
  // (or out of reach)? When a sync starts or ends, read the lists again,
  // since it may have brought some down
  const sync = useSyncStatus();
  const nothingKind = emptyPageKind(sync);
  useEffect(() => {
    if (lists.length === 0 && !sync.running) setLists(loadLists());
  }, [sync.running, sync.loaded]);

  // What each list's cards are worth, shown under its notebook. All lists go in ONE price lookup:
  // each card's key starts with its list's id, so none can be mixed up. A list's worth stays
  // missing until this device has had its prices once.
  const priceEntries = useMemo(() => lists.flatMap((l) => l.cards.map((card, i) => ({ key: `${l.id}|${i}`, card }))), [lists]);
  const listPrices = useBinderPrices(priceEntries);
  const worthNumbers = useMemo(() => {
    const sums: Record<string, number> = {};
    if (listPrices.total === null) return sums;
    // An empty one is worth nothing. One whose cards are all still on their way has no value yet.
    for (const l of lists) if (l.cards.length === 0) sums[l.id] = 0;
    for (const { key } of priceEntries) {
      if (!listPrices.byKey.has(key)) continue;
      const id = key.slice(0, key.lastIndexOf('|'));
      sums[id] = (sums[id] ?? 0) + (listPrices.byKey.get(key) ?? 0);
    }
    for (const id of Object.keys(sums)) sums[id] = Math.round(sums[id] * 100) / 100;
    return sums;
  }, [lists, priceEntries, listPrices]);

  // The lists in the order chosen with the Sort button
  const { saved: sortSaved } = useShelfSort('lists');
  const shown = useMemo(() => {
    const stamps = stampsFor(lists.map((l) => l.id));
    return sortShelf('lists', lists.map((list) => ({
      id: list.id, name: list.name, list, cards: list.cards.length, used: stamps[list.id].used, made: stamps[list.id].made,
      value: worthNumbers[list.id], symbol: list.color, shared: sharedSince('list', list.id),
    })), sortSaved);
  }, [lists, sortSaved, worthNumbers, sharesVersion()]);

  // The shelf's layout, the same as the binders': how big each notebook is and how many fit across
  const width = useContentWidth();
  const { priceStore } = useSettings();
  const { tile, gapX, gapY } = shelfSizes(width);
  const shelfWidth = Math.min(width, SHELF_MAX_WIDTH) - 2 * SHELF_PADDING;
  const columns = Math.max(1, Math.floor((shelfWidth + gapX) / (tile + gapX)));
  const gridWidth = columns * tile + (columns - 1) * gapX;
  // On a narrow tile (a phone) the count and the worth go on two lines
  const stacked = tile < 140;

  const editing = editingId ? lists.find((l) => l.id === editingId) : undefined;

  // Not signed in and not using the app on this device: the shelf shows
  // how to start (lists are saved the same way as binders)
  if (!usingBinders) return <Redirect href="/binders" />;

  return (
    // The keyboard pushes everything up instead of covering the search bar
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                          keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      {/* The shelf of notebooks. ("key" makes it start fresh when the number across changes, like a
          phone turned sideways: a FlatList can't change that while drawn.) */}
      <FlatList
        key={`columns-${columns}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? [styles.shelfRow, { width: gridWidth, gap: gapX }] : undefined}
        showsVerticalScrollIndicator={false}
        data={shown}
        keyExtractor={(list) => list.id}
        contentContainerStyle={[styles.page, { gap: gapY, paddingBottom: ADD_BUTTON_ROOM }]}
        keyboardShouldPersistTaps="handled"
        // Pull down to load the lists again
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
        // At the top: the search bar (drawn over the lists below, so its
        // drop-down can cover them), and the Sort button
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerTop} onLayout={(event) => setCoverH(event.nativeEvent.layout.height)}>
              <ListSearch onPick={openList} />
            </View>
            <ShelfSortBar area="lists" onSelect={toggleSelectMode} picking={picking} />
          </View>
        }
        ListHeaderComponentStyle={styles.headerOnTop}
        // No lists yet: an intentional empty page, not a blank screen
        ListEmptyComponent={nothingKind !== 'empty' ? <AccountNotLoaded kind={nothingKind} /> : (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Image source={require('../../../../assets/images/notebook-outline.svg')} style={styles.emptyPicture}
                   contentFit="contain" tintColor={colors.muted} accessible={false} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No lists yet</Text>
            <Text style={[styles.emptyText, { color: colors.muted }]}>Tap the red + to start one.</Text>
          </View>
        )}
        // The message line, only when something went wrong
        ListFooterComponent={message ? <Text style={[styles.message, { color: colors.error }]}>{message}</Text> : undefined}
        renderItem={({ item }) => {
          const picked = selected.includes(item.id);
          const worth = worthNumbers[item.id];
          return (
            // One notebook: tap to open, hold to pick it, Ctrl+click (Cmd on a Mac) to pick several
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${cardCountText(item.cards)}`}
              accessibilityHint="Opens the list. Hold to pick it, or use the Select button."
              accessibilityState={{ selected: picked }}
              onPress={(event) => (picking || isCtrlClick(event) ? toggleSelected(item.id) : openList(item.id))}
              onLongPress={() => { hapticTap(); setSelected((now) => (now.includes(item.id) ? now : [...now, item.id])); }}
              delayLongPress={HOLD_TO_PICK_MS}
              style={({ pressed }) => [styles.tile, { width: tile }, pressed && styles.pressed]}
            >
              {/* The notebook, with a frame and a tick over it while it's picked */}
              <View>
                <ClosedNotebook width={tile} name={item.name} cover={item.list.cover} colorCode={item.list.color} nameLayout={item.list.nameLayout} />
                {isShared(item.id) && <ShareBadge size={Math.round(tile * 0.22)} />}
                {/* An empty circle in the corner of every notebook while picking, so it is plain they can be picked */}
                {picking && !picked && (
                  <View pointerEvents="none" style={styles.pickCircleBox}>
                    <View style={[styles.pickCircle, { borderColor: colors.muted, backgroundColor: `${colors.bg}b3` }]} />
                  </View>
                )}
                {picked && (
                  <View style={[styles.pickedFrame, { borderColor: colors.accent }]}>
                    <View style={[styles.pickedTick, { backgroundColor: colors.accent }]}>
                      <Ionicons name="checkmark" size={16} color="#fff" />
                    </View>
                  </View>
                )}
              </View>
              {/* The card count, then the price store's icon and what the cards are worth */}
              <View style={[styles.captionRow, stacked && styles.captionStacked]}>
                <Text style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{cardCountText(item.cards)}</Text>
                {worth !== undefined && item.cards > 0 ? (
                  <>
                    {!stacked && <Text style={[styles.caption, { color: colors.muted }]}>·</Text>}
                    <View style={styles.worthLine}>
                      <Image source={STORE_ICONS[priceStore]} style={styles.storeIcon} contentFit="contain" />
                      <Text style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{formatPrice(worth, listPrices.currency)}</Text>
                    </View>
                  </>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />

      {/* While lists are picked: the floating bar over the top */}
      {picking && (
        <ShelfSelectionBar
          count={selected.length} noun="list" total={lists.length} busy={adding} coverHeight={coverH}
          onCopy={() => { const ids = selected; stopPicking(); copyPicked(ids); }}
          onSelectAll={() => setSelected(lists.map((l) => l.id))}
          onEdit={() => { setEditingId(selected[0]); setSelected([]); }}
          onReset={() => { const ids = selected; setSelected([]); resetPicked(ids); }}
          onShare={() => { setSharingId(selected[0]); setSelected([]); }}
          onDelete={() => { const ids = selected; setSelected([]); deletePicked(ids); }}
          onDone={stopPicking}
        />
      )}

      {/* The red "+", and the New list window it opens */}
      {/* (Hidden while picking, so it can't be tapped by mistake) */}
      {!picking && <RoundAddButton label="Add list" onPress={() => setMaking(true)} disabled={adding} />}
      {making && <NewListDialog onCreate={create} onCancel={() => setMaking(false)} />}

      {/* Edit: the name, where it's written, the symbol and the color */}
      {editing && <ListPropertiesDialog key={editing.id} list={editing} onSave={saveProperties} onCancel={() => setEditingId(null)} />}

      {/* Share: the QR code window */}
      {sharingId && <ShareDialog kind="list" id={sharingId} name={lists.find((l) => l.id === sharingId)?.name ?? ''} onClose={() => setSharingId(null)} />}
    </KeyboardAvoidingView>
  );
}

// The page's look, matching the shelf of binders
const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: SHELF_PADDING, paddingTop: TOP_SEARCH_GAP, width: '100%', maxWidth: SHELF_MAX_WIDTH, alignSelf: 'center', flexGrow: 1 },
  // (the search bar and Sort button sit in the same column as every top search bar)
  header: { gap: 10, marginBottom: 4, ...TOP_SEARCH_PLACE },
  headerOnTop: { zIndex: 10 },
  // The search box (the floating selection bar is laid over it)
  headerTop: { gap: 10 },
  // One row of notebooks: as wide as the notebooks in it, centered
  shelfRow: { alignSelf: 'center' },
  // A notebook and its card count, stacked ("userSelect: none" stops a long press selecting text)
  tile: { alignItems: 'center', gap: 8, userSelect: 'none' },
  pressed: { opacity: 0.7 },
  // A picked notebook: a frame over it, and a tick in its top corner
  pickedFrame: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderRadius: RADIUS, alignItems: 'flex-end', pointerEvents: 'none' },
  pickedTick: { margin: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pickCircleBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'flex-end' },
  pickCircle: { margin: 7, width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  // The lines under a notebook: one line, or two on a narrow tile
  caption: { fontSize: 13 },
  captionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  captionStacked: { flexDirection: 'column', gap: 2 },
  worthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  storeIcon: { width: 13, height: 13, padding: 1, borderRadius: 3, backgroundColor: '#ffffff' },
  message: { fontSize: 15, textAlign: 'center', marginTop: 8 },
  empty: { alignItems: 'center', gap: 10, padding: 28, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RADIUS * 1.4, marginTop: 8 },
  emptyPicture: { width: 64, height: 74 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
