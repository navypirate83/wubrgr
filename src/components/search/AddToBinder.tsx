/* =====================================================================
   ADD TO A BINDER, A LIST OR A DECK (the round orange "+" beside the card
   on the Card Finder)
   - Opened from a binder's pocket (the address has "?binder=<id>", and
     maybe "&binderPage=3&binderSlot=5")? "+" puts the card straight into
     that binder (that pocket, or its first empty one).
   - Opened from a list ("?list=<id>")? "+" puts the card at the end of
     that list.
   - Opened from a card in a deck ("?deck=<id>&at=<spot>", from that
     card's window in the deck)? "+" CHANGES that card: the deck's card at
     that spot becomes the card shown here (this printing, this finish),
     keeping its place and its number of copies. Then it goes back to the deck.
   - Opened on its own? "+" asks where it should go, with two panels that
     rise from the bottom of the screen ("sheets"), one after the other:
       1. "Add to a binder, a list or a deck?": Binder, List or Deck
       2. then "Add to which binder?" (one row per binder: a dot in its
          cover color, its name and card count; a binder with no room
          left gets one more page; then "New binder"), or "Add to which list?" (one row
          per list, with its card count; a list that already has this
          card can't be picked; then "New list")
          or "Add to which deck?" (one row per deck, with its format and card
          count; then "New deck")
     "New binder" opens the New binder window, "New list" a small window
     to name the list, and "New deck" a window for the deck's name and
     format; each is made with the card in it. Adding to a deck that
     already has as many copies as its format allows asks first (with
     "Add anyway").
   Only shown to someone using the binders (signed in, or locally).
   Afterwards it opens the binder (at the page with the new card), or the
   list or deck the card went into.
   ===================================================================== */

import { useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import NewBinderDialog from '@/components/binders/NewBinderDialog';
import PopupWindow from '@/components/PopupWindow';
import NewDeckDialog from '@/components/decks/NewDeckDialog';
import TextField from '@/components/TextField';
import CoverSwatch from '@/components/binders/CoverSwatch';
import {
  DEFAULT_PAGES, pocketsPerPage,
  binderName, binderPages, cardCountText, firstEmptyPocket, hasBinderCopy, isLocalMode, loadBinder, loadBinderList,
  pocketKey, sameEntry, saveBinder, saveBinderList, type Binder, type BinderCard,
  cardCount, MAX_COPIES,
} from '@/lib/binderStorage';
import { DriveError, createBinderFile, createListFile, syncBinder } from '@/lib/googleDrive';
import { coverLook } from '@/lib/covers';
import {
  addCardToList, addListToDevice, findList, loadLists, nextListName, setListCardCount, type CardList, type ListCard,
} from '@/lib/listStorage';
import {
  addCardToDeck, addDeck, copiesOf, findDeck, loadDecks, replaceDeckCard, type Deck,
} from '@/lib/deckStorage';
import { deckFormat, skipsCopyWarning } from '@/lib/deckFormats';
import { isBanned } from '@/lib/bannedCards';
import { overLimitIfAdded } from '@/lib/deckLegality';
import { askYesNo } from '@/lib/dialogs';
import { hapticTap } from '@/lib/haptics';
import { useColors } from '@/hooks/useTheme';
import { PickerSheet, ROW_HEIGHT, type Anchor } from './PickerSheet';
import SymbolText from '@/components/SymbolText';

// What the card area can ask this button to do (the A key on a computer)
export type AddToBinderHandle = { activate: () => void };

// The screen's address details ("?binder=...&binderPage=3"), as Expo
// Router hands them over: each one is text, a list of texts (if it's in
// the address twice), or missing
export type AddressParams = Record<string, string | string[] | undefined>;

type Props = {
  // The card being shown, as a binder saves it, and as a list saves it
  // (made when it's added)
  cardEntry: () => BinderCard;
  listEntry: () => ListCard;
  // The list this screen was opened from, if any: the "+" adds to it
  toList: string | null;
  // The deck card this screen was opened from, if any (the deck, and the
  // card's spot in it): the "+" changes that card to the one shown
  toDeck: { id: string; at: number } | null;
  // The binder this screen was opened from, and the pocket to fill (from
  // the address), if any
  fromBinder: string | null;
  pocket: { page: number; slot: number } | null;
  // Show a message under the search box (red if it's a problem), or
  // clear it (null)
  onMessage: (text: string | null, isError?: boolean) => void;
  // Where the button sits (the card area decides)
  style?: StyleProp<ViewStyle>;
  ref?: Ref<AddToBinderHandle>;
};

// One address detail as plain text (the first one, if it's there twice)
export function addressValue(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

// Read the pocket to fill from the address ("binderPage=3&binderSlot=5").
// It must be a real pocket; otherwise there's none.
export function pocketFromAddress(params: AddressParams): { page: number; slot: number } | null {
  const page = parseInt(addressValue(params.binderPage) ?? '', 10);
  const slot = parseInt(addressValue(params.binderSlot) ?? '', 10);
  const valid = page >= 1 && slot >= 1 && slot <= pocketsPerPage();
  return valid ? { page, slot } : null;
}

// The parts of a deck a card can go on (the sideboard only for formats that have one)
const DECK_BOARDS: { id: 'main' | 'side' | 'maybe'; label: string }[] = [
  { id: 'main', label: 'Main deck' },
  { id: 'side', label: 'Sideboard' },
  { id: 'maybe', label: 'Maybe board' },
];

export default function AddToBinder({ cardEntry, listEntry, toList, toDeck, fromBinder, pocket, onMessage, style, ref }: Props) {
  const colors = useColors();
  // Is the menu open, is the New binder window open, and is something
  // being saved (so nothing can be tapped twice)?
  // Which sheet is open ("kind": Binder or List?, then "binder" or
  // "list": which one?), whether the New binder window is open, the name
  // being typed in the New list window (null: closed), and whether
  // something is being saved (so nothing can be tapped twice)
  const [menu, setMenu] = useState<'kind' | 'binder' | 'list' | 'deck' | 'board' | null>(null);
  // The deck that was picked, while the sheet asks which board of it the card goes on
  const [boardDeck, setBoardDeck] = useState<Deck | null>(null);
  // The round "+" button, and where it is on the screen: the choices drop
  // down from it (see PickerSheet.tsx)
  const plusButton = useRef<ComponentRef<typeof Pressable>>(null);
  const [anchor, setAnchor] = useState<Anchor | undefined>(undefined);
  const [newOpen, setNewOpen] = useState(false);
  const [newListName, setNewListName] = useState<string | null>(null);
  const [newDeckOpen, setNewDeckOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Close the open sheet, then do the next thing (open another sheet or
  // window). iPhones can't open one pop-up while another is still fading
  // away, so there it waits a moment.
  function afterClosing(next: () => void) {
    setMenu(null);
    setTimeout(next, Platform.OS === 'ios' ? 350 : 0);
  }

  // Tapping "+": add straight to the list or binder it came from, or ask
  // where it should go.
  function activate() {
    if (busy) return;
    hapticTap();
    if (toDeck) changeDeckCard(toDeck);
    else if (toList) addToList(toList);
    else if (fromBinder) addCardToBinder(fromBinder, pocket);
    else if (plusButton.current) {
      plusButton.current.measureInWindow((x, y, width, height) => { setAnchor({ x, y, width, height }); setMenu('kind'); });
    } else setMenu('kind');
  }

  // Put the card being shown at the end of a list, then go to the list. If the
  // list already has that exact printing, it gets one more copy instead
  // (a list can hold several copies of a card, like a binder).
  function addToList(id: string) {
    setMenu(null);
    const entry = listEntry();
    const list = findList(id);
    const index = list ? list.cards.findIndex((card) => sameEntry(card, entry)) : -1;
    if (list && index >= 0) {
      const have = cardCount(list.cards[index]);
      if (have >= MAX_COPIES) {
        onMessage(`This list already has ${MAX_COPIES} copies of ${entry.name}.`, true);
        return;
      }
      setListCardCount(id, index, have + 1);
    } else {
      addCardToList(id, entry);
    }
    onMessage(null);
    router.navigate(`/binders/list/${encodeURIComponent(id)}` as never);
  }

  // Opened from a card in a deck: that card becomes the card being shown
  // (its place and copies stay), then go back to the deck. If the card has
  // moved or gone since (the deck changed), the card is added instead.
  function changeDeckCard(target: { id: string; at: number }) {
    setMenu(null);
    if (!replaceDeckCard(target.id, target.at, listEntry())) addCardToDeck(target.id, listEntry());
    onMessage(null);
    // This screen stays open behind the tabs, so forget which deck card it
    // was opened from (opening the Card Finder again on its own shouldn't change it)
    router.setParams({ deck: undefined, at: undefined });
    router.navigate(`/binders/deck/${encodeURIComponent(target.id)}` as never);
  }

  // Put the card being shown into a deck (one more copy if the deck has
  // this printing already), then go to the deck. A deck that already has as
  // many copies as its format allows asks first (basic lands, snow-covered
  // basics and Wastes never ask).
  // The board was picked too (main deck, sideboard or maybe board). The maybe
  // board asks nothing: its cards don't count towards the deck.
  async function addToDeck(id: string, board: 'main' | 'side' | 'maybe') {
    setMenu(null);
    setBoardDeck(null);
    const deck = findDeck(id);
    if (!deck) return;
    const entry = listEntry();
    const format = deckFormat(deck.format);
    if (board !== 'maybe') {
      // A card banned in this format asks first
      if (await isBanned(format.code, entry.name)) {
        const sure = await askYesNo(`${entry.name} is banned`, `${entry.name} is banned in ${format.name}. Are you sure you want to add it?`, 'Add anyway', 'Cancel');
        if (!sure) return;
      }
      const have = copiesOf(deck, entry.name);
      if (have >= format.copyLimit && !skipsCopyWarning(entry.name)) {
        const why = format.copyLimit === 1
          ? `${format.name} decks are singleton: one copy of each card. (A few cards allow more.)`
          : `${format.name} decks allow up to ${format.copyLimit} copies of a card. (A few cards allow more.)`;
        const yes = await askYesNo(`${entry.name} is already in this deck`, `The deck has ${have} ${have === 1 ? 'copy' : 'copies'}. ${why}`, 'Add anyway', 'Cancel');
        if (!yes) return;
      }
    }
    // A main deck that would go over its size asks first too
    const over = board === 'main' ? overLimitIfAdded(deck, format, 1) : null;
    if (over) {
      const sure = await askYesNo('Over the limit', `Adding ${entry.name} to the main deck would make it ${over.total} cards. A ${format.name} deck has at most ${over.limit}.`, 'Add anyway', 'Cancel');
      if (!sure) return;
    }
    addCardToDeck(id, entry, board);
    onMessage(null);
    router.navigate(`/binders/deck/${encodeURIComponent(id)}` as never);
  }

  // "Create" in the New deck window: make the deck with the card in it, then go to it
  function addCardToNewDeck(name: string, format: string) {
    setNewDeckOpen(false);
    const id = addDeck(name, format);
    addCardToDeck(id, listEntry());
    onMessage(null);
    router.navigate(`/binders/deck/${encodeURIComponent(id)}` as never);
  }

  // "Create" in the New list window: make the list (in Google Drive when
  // signed in) with the card in it, at the end of the lists, then go to it
  async function addCardToNewList() {
    const name = (newListName ?? '').trim() || nextListName();
    setNewListName(null);
    setBusy(true);
    onMessage('Making the new list…');
    try {
      const cards = [listEntry()];
      const file = await createListFile(name, cards);
      addListToDevice(file.id, name, cards);   // Drive already has these cards
      onMessage(null);
      setBusy(false);
      router.navigate(`/binders/list/${encodeURIComponent(file.id)}` as never);
    } catch (err) {
      driveProblem(err, 'Couldn\'t make the new list.');
      setBusy(false);
    }
  }
  // Let the card area press it too (the A key)
  useImperativeHandle(ref, () => ({ activate }));

  // A Drive problem: signed out says to sign in again; anything else says what went wrong.
  function driveProblem(err: unknown, what: string) {
    onMessage(err instanceof DriveError && err.signedOut
      ? 'You have been signed out. Log in again from the Home screen, then try again.'
      : `${what} ${(err as Error).message}`, true);
  }

  // Go to the binder the card went into, opened to the page with the new
  // card. (The binder screen then saves the change to Google Drive.)
  // This screen stays open behind the tabs, so first it's tidied up: the
  // message cleared, the "+" ready again, and the pocket it was asked to
  // fill forgotten (it's full now, so adding again from here goes to the
  // binder's first empty pocket instead of replacing this card).
  function goToBinder(id: string, page: number) {
    onMessage(null);
    setBusy(false);
    if (pocket) router.setParams({ binderPage: undefined, binderSlot: undefined });
    router.push(`/binders/${encodeURIComponent(id)}?page=${page}`);
  }

  // Save the card being shown into a binder: into "target" (a pocket),
  // or the binder's first empty pocket.
  async function addCardToBinder(id: string, target: { page: number; slot: number } | null) {
    setMenu(null);
    setBusy(true);
    // A binder picked from the menu may have been changed on another
    // device (or never opened on this one), so get its latest cards
    // from Google Drive first: otherwise the card could land in a pocket
    // that's already taken. (Used locally, this device has the only copy.)
    if (!fromBinder && !isLocalMode()) {
      onMessage('Getting your binder…');
      try {
        await syncBinder(id);
      } catch (err) {
        // Only go ahead if this device already has a copy to add to.
        if (!hasBinderCopy(id)) {
          driveProblem(err, 'Couldn\'t get your binder.');
          setBusy(false);
          return;
        }
      }
    }

    const cards = loadBinder(id);
    let spot = target ?? firstEmptyPocket(cards, binderPages(id));
    if (!spot) {
      // Every pocket is taken: a binder grows as cards are added, so give it
      // one more page (saved in the binder list) and use that page's first pocket.
      const pages = binderPages(id) + 1;
      saveBinderList(loadBinderList().map((b) => (b.id === id ? { ...b, pages } : b)));
      spot = { page: pages, slot: 1 };
    }
    const entry = cardEntry();
    cards[pocketKey(spot.page, spot.slot)] = entry;
    // Saved here, marked "needs saving to Drive" (The Shelf saves it there).
    if (!saveBinder(cards, id)) {
      onMessage('This device blocked saving, so the card could not be added.', true);
      setBusy(false);
      return;
    }
    goToBinder(id, spot.page);
  }

  // "Create binder" in the New binder window: make the new binder with the
  // card in its first pocket, at the end of the shelf, then go to it.
  async function addCardToNewBinder(name: string, color: string | null, cover: string) {
    setNewOpen(false);
    setBusy(true);
    onMessage('Making the new binder…');
    try {
      const entry = cardEntry();
      const cards = { [pocketKey(1, 1)]: entry };
      const list = loadBinderList();
      const file = await createBinderFile(name, cards, color, list.length, cover);
      saveBinderList([...list, { id: file.id, name, color, cover, pages: DEFAULT_PAGES }]);
      saveBinder(cards, file.id, { dirty: false });   // Drive already has these cards
      goToBinder(file.id, 1);
    } catch (err) {
      driveProblem(err, 'Couldn\'t make the new binder.');
      setBusy(false);
    }
  }

  // "New binder" in the menu: close the menu, then open the New binder window
  function openNewBinder() {
    afterClosing(() => setNewOpen(true));
  }

  // The binders and lists for the sheets, read fresh each time one opens,
  // with each binder's card count and whether it's full, and whether a
  // list already has this card
  const binders = menu ? loadBinderList() : [];
  const lists = menu ? loadLists() : [];
  const decks = menu ? loadDecks() : [];
  const countOf = (binder: Binder) => Object.keys(loadBinder(binder.id)).length;
  const hasCard = (list: CardList) => {
    const entry = cardEntry();
    return list.cards.some((c) => sameEntry(c, entry));
  };

  return (
    <>
      {/* The round "+" button (a spinning wheel while it's saving) */}
      <Pressable
        ref={plusButton}
        accessibilityRole="button"
        accessibilityLabel={toDeck ? 'Use this card in the deck' : toList ? 'Add to list' : fromBinder ? 'Add to binder' : 'Add to a binder, a list or a deck'}
        accessibilityHint={toDeck ? `Changes the card in ${findDeck(toDeck.id)?.name ?? 'the deck'} to this one`
          : toList ? `Puts this card into ${findList(toList)?.name ?? 'the list'}`
          : fromBinder ? `Puts this card into ${binderName(fromBinder)}` : 'Asks whether it goes in a binder, a list or a deck'}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={activate}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.accent, boxShadow: colors.shadow },
          pressed && styles.pressed,
          busy && styles.busy,
          style,
        ]}
      >
        {busy
          ? <ActivityIndicator color={colors.accentText} />
          : <Ionicons name="add" size={28} color={colors.accentText} />}
      </Pressable>

      {/* 1. "Add to a binder, a list or a deck?": Binder, List or Deck, each
          with its line drawing and how many there are */}
      {menu === 'kind' && (
        <PickerSheet
          anchor={anchor}
          title="Add to a binder, a list or a deck?"
          items={['binder', 'list', 'deck'] as const}
          keyOf={(kind) => kind}
          labelOf={(kind) => (kind === 'binder' ? 'Binder' : kind === 'list' ? 'List' : 'Deck')}
          renderRow={(kind) => (
            <>
              <Image
                source={kind === 'binder'
                  ? require('../../../assets/images/binder-outline.svg')
                  : kind === 'list'
                    ? require('../../../assets/images/notebook-outline.svg')
                    : require('../../../assets/images/deckbox-outline.svg')}
                style={styles.kindPicture} contentFit="contain" tintColor={colors.text} />
              <Text style={[styles.name, { color: colors.text }]}>{kind === 'binder' ? 'Binder' : kind === 'list' ? 'List' : 'Deck'}</Text>
              <Text style={[styles.count, { color: colors.muted }]}>
                {kind === 'binder'
                  ? `${binders.length} ${binders.length === 1 ? 'binder' : 'binders'}`
                  : kind === 'list'
                    ? `${lists.length} ${lists.length === 1 ? 'list' : 'lists'}`
                    : `${decks.length} ${decks.length === 1 ? 'deck' : 'decks'}`}
              </Text>
            </>
          )}
          onPick={(kind) => afterClosing(() => setMenu(kind))}
          onClose={() => setMenu(null)}
        />
      )}

      {/* 2. "Add to which list?": one row per list, then "New list" */}
      {menu === 'list' && (
        <PickerSheet
          anchor={anchor}
          title="Add to which list?"
          items={lists}
          keyOf={(list) => list.id}
          labelOf={(list) => `${list.name}, ${hasCard(list) ? 'already has this card: adds one more copy' : cardCountText(list.cards.length)}`}
          isDisabled={() => busy}
          renderRow={(list) => (
            <>
              <SymbolText style={[styles.name, { color: colors.text }]} numberOfLines={1}>{list.name}</SymbolText>
              <Text style={[styles.count, { color: colors.muted }]}>
                {hasCard(list) ? 'Has it: adds one more' : cardCountText(list.cards.length)}
              </Text>
            </>
          )}
          onPick={(list) => addToList(list.id)}
          onClose={() => setMenu(null)}
          // The "New list" row at the end: a "+" in an orange dot, with a
          // thin line above it (unless it's the only row)
          footer={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New list"
              disabled={busy}
              onPress={() => afterClosing(() => setNewListName(nextListName()))}
              style={({ pressed }) => [
                styles.newRow,
                lists.length > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <View style={[styles.dot, styles.plusDot, { backgroundColor: colors.accent }]}>
                <Ionicons name="add" size={18} color="#ffffff" />
              </View>
              <Text style={[styles.name, { color: colors.text }]}>New list</Text>
            </Pressable>
          }
        />
      )}

      {/* 2. "Add to which deck?": one row per deck, then "New deck" */}
      {menu === 'deck' && (
        <PickerSheet
          anchor={anchor}
          title="Add to which deck?"
          items={decks}
          keyOf={(deck: Deck) => deck.id}
          labelOf={(deck: Deck) => `${deck.name}, ${deckFormat(deck.format).name}, ${cardCountText(deck.cards.length)}`}
          isDisabled={() => busy}
          renderRow={(deck: Deck) => (
            <>
              <SymbolText style={[styles.name, { color: colors.text }]} numberOfLines={1}>{deck.name}</SymbolText>
              <Text style={[styles.count, { color: colors.muted }]}>
                {deckFormat(deck.format).name} · {cardCountText(deck.cards.length)}
              </Text>
            </>
          )}
          onPick={(deck: Deck) => afterClosing(() => { setBoardDeck(deck); setMenu('board'); })}
          onClose={() => setMenu(null)}
          // The "New deck" row at the end: a "+" in an orange dot, with a
          // thin line above it (unless it's the only row)
          footer={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New deck"
              disabled={busy}
              onPress={() => afterClosing(() => setNewDeckOpen(true))}
              style={({ pressed }) => [
                styles.newRow,
                decks.length > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <View style={[styles.dot, styles.plusDot, { backgroundColor: colors.accent }]}>
                <Ionicons name="add" size={18} color="#ffffff" />
              </View>
              <Text style={[styles.name, { color: colors.text }]}>New deck</Text>
            </Pressable>
          }
        />
      )}

      {/* 3. "Which board?": the main deck, the sideboard (only decks whose
          format has one) or the maybe board, for the deck just picked */}
      {menu === 'board' && boardDeck && (
        <PickerSheet
          anchor={anchor}
          title={`Add to which part of ${boardDeck.name}?`}
          items={DECK_BOARDS.filter((board) => board.id !== 'side' || deckFormat(boardDeck.format).sideboard > 0)}
          keyOf={(board) => board.id}
          labelOf={(board) => board.label}
          isDisabled={() => busy}
          renderRow={(board) => <Text style={[styles.name, { color: colors.text }]}>{board.label}</Text>}
          onPick={(board) => addToDeck(boardDeck.id, board.id)}
          onClose={() => { setMenu(null); setBoardDeck(null); }}
        />
      )}

      {/* 2. "Add to which binder?" */}
      {menu === 'binder' && (
        <PickerSheet
          anchor={anchor}
          title="Add to which binder?"
          items={binders}
          keyOf={(binder) => binder.id}
          labelOf={(binder) => {
            const count = countOf(binder);
            return `${binder.name}, ${count} ${count === 1 ? 'card' : 'cards'}`;
          }}
          isDisabled={() => busy}
          renderRow={(binder) => {
            const count = countOf(binder);
            return (
              <>
                {/* A little dot in the binder's cover color */}
                <CoverSwatch shades={coverLook(binder.cover).shades} style={styles.dot} />
                <SymbolText style={[styles.name, { color: colors.text }]} numberOfLines={1}>{binder.name}</SymbolText>
                <Text style={[styles.count, { color: colors.muted }]}>
                  {`${count} ${count === 1 ? 'card' : 'cards'}`}
                </Text>
              </>
            );
          }}
          onPick={(binder) => addCardToBinder(binder.id, null)}
          onClose={() => setMenu(null)}
          // The "New binder" row at the end: a "+" in an orange dot, with
          // a thin line above it (unless it's the only row)
          footer={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New binder"
              disabled={busy}
              onPress={openNewBinder}
              style={({ pressed }) => [
                styles.newRow,
                binders.length > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <View style={[styles.dot, styles.plusDot, { backgroundColor: colors.accent }]}>
                <Ionicons name="add" size={18} color="#ffffff" />
              </View>
              <Text style={[styles.name, { color: colors.text }]}>New binder</Text>
            </Pressable>
          }
        />
      )}

      {/* The New deck window: its name and format */}
      {newDeckOpen && (
        <NewDeckDialog onCreate={addCardToNewDeck} onCancel={() => setNewDeckOpen(false)} />
      )}

      {/* The New binder window */}
      {newOpen && (
        <NewBinderDialog onCreate={addCardToNewBinder} onCancel={() => setNewOpen(false)} />
      )}

      {/* The New list window: its name (a name like "List 2" is filled in) */}
      {newListName !== null && (
        <PopupWindow title="New list" onClose={() => setNewListName(null)}
                     buttons={[
                       { label: 'Cancel', onPress: () => setNewListName(null), kind: 'secondary' },
                       { label: 'Create list', onPress: addCardToNewList },
                     ]}>
          <TextField
            label="Name"
            value={newListName}
            onChangeText={setNewListName}
            onSubmitEditing={addCardToNewList}
            returnKeyType="done"
            selectTextOnFocus
            maxLength={40}
            autoCapitalize="words"
          />
        </PopupWindow>
      )}
    </>
  );
}

// The look: a round 48-point button (big enough for a thumb), and the
// menu's rows (the dot, the name taking the spare room, then the count)
const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.94 }] },
  busy: { opacity: 0.7 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  plusDot: { alignItems: 'center', justifyContent: 'center', borderWidth: 0 },
  name: { flex: 1, minWidth: 0, fontSize: 16 },
  // The Binder / List rows' line drawings
  kindPicture: { width: 32, height: 26 },
  count: { fontSize: 13 },
  newRow: {
    height: ROW_HEIGHT, paddingHorizontal: 10, marginTop: 4, borderRadius: 8,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
});
