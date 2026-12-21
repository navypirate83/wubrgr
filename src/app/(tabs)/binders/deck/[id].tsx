/* =====================================================================
   ONE DECK (/binders/deck/<id>)
   An opened deck, with the basics of a list (see list/[id].tsx): its
   cards as a LIST or a GRID of card pictures (the buttons under the search
   bar, remembered the same way as a list's), the same sort menu, header
   bars between groups, foil borders, prices and the line of totals, the
   grid's zoom, and a download button (the deck as a .CSV file).
   From top to bottom: the search bar (see components/decks/DeckSearchBar.tsx)
   with its Search / Add switch, the List / Grid switch with the sort and
   download button, then the cards.
   - SEARCH (the switch's first position): the bar narrows the deck's own
     cards as you type, by name or type, like a list's search box.
   - ADD: type a card's name and tap the "+" on the card you want; the first
     printing that comes up is added. The drop-down closes when you tap
     anywhere else (the invisible cover below does that), and the switch
     under the bar limits the search to cards in your binders.
   - DRAGGING (computers): a card picture dragged in from Scryfall or EDHREC
     and dropped anywhere over the cards is added too, like in a list.
   Tapping a card opens its window, the same one the binders' and lists'
   cards have: a big picture (tap it to open the card in the Card Finder),
   what it does, how many copies (− and +), Move to the main deck, the
   sideboard or the maybe board (whichever it isn't on), and Delete from
   deck (it asks first). A deck isn't part of your collection, so nothing
   moves a card from a deck into a binder; a card you don't own has "Add to
   a binder/list" instead, and stays in the deck. The "− 3 +" bar on a card works as
   in a list: − on the last copy asks about deleting the card.
   Too many copies: adding a card the deck already has as many of as its
   format allows (1 in Commander-style formats, 4 in the others) shows a
   window about it, with "Add anyway" because some cards break the limit.
   Basic lands, snow-covered basic lands and Wastes never ask.
   POWER BRACKET (Commander decks only): a button under the sort bar shows the
   deck's Commander Bracket ("Bracket 3 · Clash", or "Set power bracket"). Tap
   it to choose one of the five, or "Not rated" (see deckBrackets.ts). It also
   shows on the deck's row on the Decks page. The deck's Game Changer cards get
   a yellow border and a small gold star (and a "GC" tag in the list view), and a
   "Game Changers only" button next to the bracket button shows just those cards; 1 to 3 of them make the deck at least Bracket 3 (3, 4 or 5
   may be chosen) and 4 or more make it at least Bracket 4 (4 or 5), and the
   other brackets are greyed out in the window. When the window opens (and the Settings switch "Check decks for combos" is on, and you have an account) it
   also asks the server for the deck's two-card combos (see combos.ts): any found make the deck at least Bracket 4, and a line in the window opens the list.

   COMMAND ZONE (Commander-style formats): at the top of the card list (it scrolls up out of the way with the cards), one or two spots
   for the cards kept outside the deck: a commander (and a partner or a
   Background only if its abilities call for one), or an Oathbreaker and its
   signature spell (see components/decks/CommandZone.tsx and lib/deckZones.ts).
   The commanders count in the line of totals: the cards, how many different, the
   names and the price all include them (on the main deck, not the sideboard).
   A spot is filled two ways: tap it to search the cards allowed there, or open
   a card in the deck and tap "Make commander" in its window.
   SIDEBOARD (formats that have one): "Main deck" and "Sideboard" tabs
   switch between the two lists; a "+" or a dragged picture adds to the one
   showing; a card's window can move it between them.
   Decks are saved on this device and in your account (see lib/deckStorage.ts
   and serverSync.ts). The header shows the deck's name with a check mark
   beside it: green when everything is saved (and in the account, when
   logged in), red while a change has only reached this device; tap it to
   see which.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import EmptyState from '@/components/EmptyState';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { TOP_SEARCH_PLACE } from '@/components/SearchField';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useColors } from '@/hooks/useTheme';
import { useAccount } from '@/hooks/useAccount';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { useContentWidth } from '@/hooks/useMenuStyle';
import ShelfSwitch from '@/components/binders/ShelfSwitch';
import DeckSearchBar, { type DeckSearchMode } from '@/components/decks/DeckSearchBar';
import CardList, { type CardEntry } from '@/components/binder/CardList';
import { PickerButton, PickerSheet, SheetRowText, type Anchor } from '@/components/search/PickerSheet';
import { matchesOwnFilter, ownCounts, OWN_FILTERS, type OwnFilter } from '@/lib/deckOwnFilter';
import SelectionBar, { SelectionCover } from '@/components/binder/SelectionBar';
import { useCardSelection } from '@/hooks/useCardSelection';
import ViewSwitch, { ToolButton } from '@/components/binder/ViewSwitch';
import ShareDialog from '@/components/share/ShareDialog';
import CardScreen, { BINDER_ICON } from '@/components/binder/CardScreen';
import AddToCollectionDialog from '@/components/decks/AddToCollectionDialog';
import PopupWindow from '@/components/PopupWindow';
import DeckChatDialog from '@/components/decks/DeckChatDialog';
import Button from '@/components/Button';
import { addCardToDeck, commandCard, copiesOf, fillDeckDetails, findDeck, moveToMain, moveToZone, placeInCommandZone, setDeckBracket, setDeckCardCount, setDeckCards, updateDeckCard, zoneOf, type Deck, type DeckCard } from '@/lib/deckStorage';
import CommandZone from '@/components/decks/CommandZone';
import SlotSearchDialog from '@/components/decks/SlotSearchDialog';
import { allowedInSlot, deckCardFromPrint, secondSpotShows, slotHint, slotName, slotQuery, zoneExtraOf } from '@/lib/deckZones';
import { deckFormat, skipsCopyWarning } from '@/lib/deckFormats';
import { BRACKETS, bracketAllowed, bracketText, countFastMana, countGameChangers, effectiveBracket, hasBrackets, lowestBracket } from '@/lib/deckBrackets';
import { useGameChangers } from '@/lib/gameChangers';
import { isBanned, useBanned } from '@/lib/bannedCards';
import { deckProblems, overLimitIfAdded } from '@/lib/deckLegality';
import { breakText, cardBreaks, deckCheck, deckIdentity } from '@/lib/deckRules';
import ManaCost from '@/components/lists/ManaCost';
import { assignPrinting, choicesFor, loadOwned, marksFor, normalizeOwnership, type Mark, type OwnedPrint } from '@/lib/deckOwnership';
import { Image } from 'expo-image';
import { pictureSource } from '@/lib/http';
import { cardsAcross, chooseDeckSort, chooseDeckThen, deckSort, deckSortReversed, deckThen, listViewMode, onBinderViewChange, onCardsAcrossChange, setListViewMode, sortHeadersOn } from '@/lib/binderView';
import { headerFor, parseThen, sortEntries } from '@/lib/binderSort';
import { neighbourKeys } from '@/lib/cardNeighbours';
import { CARD_BACK, costAndType, imageFor, isDoubleSided } from '@/lib/cards';
import { useCardAreaDrop } from '@/hooks/useCardAreaDrop';
import { binderCardFrom, lookupFromDrop } from '@/lib/cardDrop';
import { bestMatch, isSearching, makeNameFilter } from '@/lib/nameFilter';
import { detailsOf, identityNote, costAndTypeOf, finishParam } from '@/lib/cardDetails';
import { cardCount, cardCountText, MAX_COPIES, samePrinting } from '@/lib/binderStorage';
import { cardByNamePath, cardBySetPath, loadOneCard, type ScryfallCard } from '@/lib/scryfall';
import ImportCardsDialog from '@/components/ImportCardsDialog';
import DownloadDialog from '@/components/DownloadDialog';
import CardsToGetDialog from '@/components/decks/CardsToGetDialog';
import { importIntoDeck, summaryText, type ImportSummary } from '@/lib/deckImportRun';
import { copyDeckText, downloadDeckCsv, downloadDeckText } from '@/lib/binderDownload';
import { askYesNo, showMessage } from '@/lib/dialogs';
import { useChangesWaiting } from '@/hooks/useChangesWaiting';
import SymbolText from '@/components/SymbolText';
import { useDeckCombos } from '@/hooks/useDeckCombos';
import ComboList from '@/components/decks/ComboList';

// The Card Finder's address for a card in this deck: that exact printing
// (side, language, foil), and which deck card it is (the deck and its spot),
// so the Card Finder's "+" can change that card to the printing picked
function finderLinkFor(deckId: string, index: number, card: DeckCard): string {
  const params = new URLSearchParams();
  params.set('set', card.set);
  params.set('number', card.number);
  if (card.face === 1) params.set('face', 'back');
  if (card.lang) params.set('lang', card.lang);
  const finish = finishParam(card);
  if (finish) params.set('foil', finish);
  params.set('deck', deckId);
  params.set('at', String(index));
  return `/search?${params}`;
}

// How each place reads in "X is now ..."
const ZONE_WORDS = { main: 'in the main deck', side: 'in the sideboard', maybe: 'on the maybe board' } as const;
const ZONE_NAMES = { main: 'Main deck', side: 'Sideboard', maybe: 'Maybe board' } as const;

export default function DeckScreen() {
  const colors = useColors();
  const { announce } = useAnnouncer();
  const navigation = useNavigation();
  const { usingBinders } = useAccount();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  // The deck (this device's copy), and the note under the search bar
  const [deck, setDeck] = useState<Deck | undefined>(() => findDeck(id));
  const [note, setNote] = useState('');
  // The search bar: Search (narrow this deck's cards) or Add, what's typed to
  // narrow them, and whether the Add drop-down is showing
  const [searchMode, setSearchMode] = useState<DeckSearchMode>('search');
  const [filter, setFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  // Which list shows (the main deck or the sideboard), and which command zone
  // spot's search window is open (null: none)
  const [tab, setTab] = useState<'main' | 'side' | 'maybe'>('main');
  const [slotSearch, setSlotSearch] = useState<0 | 1 | null>(null);
  // The format and what it asks for outside the main deck (formats with no
  // sideboard always show the main deck)
  const format = deckFormat(deck?.format);
  // (The maybe board is in every format; the sideboard only in those that have one)
  const shownZone: 'main' | 'side' | 'maybe' = tab === 'maybe' ? 'maybe' : format.sideboard > 0 ? tab : 'main';
  // Picking several cards at once (a long press): their spots in the deck, as text (see useCardSelection.ts)
  const selection = useCardSelection();
  // A card is being looked up: don't start a second add until it's done
  const busy = useRef(false);
  // The held card's window (its spot in the deck), and the card being moved
  // to a binder (the pop-up list of binders)
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  // The deck card being added to a binder or list (its spot in the deck), for cards you don't own
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  // The import window (the upload button) and the download window (the download button)
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // The "Cards to get" window (the deck's shopping list: what isn't in your binders yet)
  const [shopping, setShopping] = useState(false);
  // Is the Share (QR code) window open?
  const [sharing, setSharing] = useState(false);
  // The "Chat assistant" window: may a chat assistant change this deck, its rules for chat, and undo
  const [chatting, setChatting] = useState(false);
  // Is the power bracket window open?
  const [picking, setPicking] = useState(false);

  /* ----- The cards as the list and grid show them (the same as a list) ----- */

  // How the cards are shown (a list or a grid), the sort, and the grid's zoom
  const mode = useSyncExternalStore(onBinderViewChange, listViewMode, listViewMode);
  const sort = useSyncExternalStore(onBinderViewChange, deckSort, deckSort);
  const reversed = useSyncExternalStore(onBinderViewChange, deckSortReversed, deckSortReversed);
  // The "then by" sort: puts cards the sort above can't tell apart in order
  const thenSaved = useSyncExternalStore(onBinderViewChange, deckThen, deckThen);
  const then = useMemo(() => parseThen(thenSaved), [thenSaved]);
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  const headersOn = useSyncExternalStore(onBinderViewChange, sortHeadersOn, sortHeadersOn);
  const contentWidth = useContentWidth();

  // Game Changers (Commander only): marked with a yellow border, and they set the lowest bracket the deck may have
  const isGameChanger = useGameChangers();
  const gameChangers = deck && hasBrackets(format.code) ? countGameChangers(deck.cards, isGameChanger) : 0;
  // Fast mana cards (the 12 Permanent Fast Mana cards) also raise the lowest bracket
  const fastMana = deck && hasBrackets(format.code) ? countFastMana(deck.cards) : 0;
  // The combo check (Commander only): when the Power bracket window opens, the server is asked which two-card combos the
  // deck has (see hooks/useDeckCombos.ts). It needs an account and the "Check decks for combos" switch in Settings.
  const { on: comboOn, state: comboState, count: comboCount } = useDeckCombos(deck?.cards, !!deck && hasBrackets(format.code), picking);
  // Is the list of combos open?
  const [showingCombos, setShowingCombos] = useState(false);
  // The bracket the deck counts as: the one chosen, raised to the lowest allowed if it has Game Changers, fast mana or combos
  const bracket = deck && hasBrackets(format.code) ? effectiveBracket(deck.bracket, gameChangers, fastMana, comboCount) : undefined;
  // Showing only the Game Changer cards? (A button next to the bracket button turns it on and off.)
  const [onlyGameChangers, setOnlyGameChangers] = useState(false);

  // What's in your binders (cards on lists don't count): each card name with
  // the printings you own and how many copies of each. From it, each deck card
  // gets a border: a card you don't own has a solid red one; a card you own,
  // but not this printing, has a dashed red one (tap it to pick a printing
  // you own). See deckOwnership.ts.
  const [owned, setOwned] = useState(loadOwned);
  const marks = useMemo(() => {
    const byCard = new Map<DeckCard, Mark>();
    if (deck) marksFor(deck.cards, owned).forEach((mark, i) => byCard.set(deck.cards[i], mark));
    return byCard;
  }, [deck, owned]);
  const isMissing = useCallback((card: { name: string }) => marks.get(card as DeckCard) ?? false, [marks]);

  // THE "SHOW" BOX (next to the bracket button): hide the cards you do own, so only what you still need is left.
  // "All cards", "Cards I don't own" (solid red border), "Versions I don't own" (dashed red border) or both. It only
  // hides cards: nothing in the deck changes (see deckOwnFilter.ts). Where its drop-down opens: ownAnchor.
  const [ownFilter, setOwnFilter] = useState<OwnFilter>('all');
  const [ownAnchor, setOwnAnchor] = useState<Anchor | null>(null);

  // The cards in the list showing (the main deck or the sideboard; the command
  // zone cards have their own spots), each with its "key": its spot in the
  // deck (0 is the first), as text
  const allEntries = useMemo<CardEntry[]>(
    () => (deck?.cards ?? []).map((card, index) => ({ key: String(index), card }))
      .filter((entry) => zoneOf(entry.card as DeckCard) === shownZone),
    [deck, shownZone],
  );
  // The cards to show: all of them, or, in Search as you type, those whose
  // name matches (a forgiving search, so small typos and spacing don't
  // matter) or whose type line contains what's typed
  const searching = searchMode === 'search' && isSearching(filter);
  const nameFilter = useMemo(() => makeNameFilter(allEntries, (entry) => entry.card.name), [allEntries]);
  const baseEntries = useMemo<CardEntry[]>(() => {
    if (!searching) return allEntries;
    const byName = new Set(nameFilter(filter).map((entry) => entry.key));
    const typed = filter.trim().toLowerCase();
    return allEntries.filter((entry) => byName.has(entry.key) || ((entry.card as DeckCard).typeLine ?? '').toLowerCase().includes(typed));
  }, [searching, nameFilter, filter, allEntries]);
  // What the cards are worth, and their details from Scryfall (for sorting).
  // Looked up for the whole deck, so typing in the search box doesn't start
  // a new lookup each time.
  // The commanders (the command zone's cards) count towards the deck's total price and number of cards, so
  // they're priced too, though they aren't in the list. (On the sideboard tab they don't count.)
  const commandEntries = useMemo<CardEntry[]>(
    () => shownZone !== 'main' ? [] : (deck?.cards ?? []).map((card, index) => ({ key: String(index), card }))
      .filter((entry) => zoneOf(entry.card as DeckCard) === 'command'),
    [deck, shownZone],
  );
  const pricedEntries = useMemo(() => (commandEntries.length > 0 ? [...allEntries, ...commandEntries] : allEntries), [allEntries, commandEntries]);
  const prices = useBinderPrices(pricedEntries);
  // (with "Game Changers only" on, just those)
  const entries = useMemo<CardEntry[]>(
    () => sortEntries(
      (onlyGameChangers ? baseEntries.filter((entry) => isGameChanger(entry.card.name)) : baseEntries)
        .filter((entry) => matchesOwnFilter(isMissing(entry.card), ownFilter)),
      sort, reversed, { printings: prices.printings, prices: prices.eachByKey, currency: prices.currency, slot: prices.slot }, then,
    ),
    [baseEntries, onlyGameChangers, isGameChanger, gameChangers, ownFilter, isMissing, sort, reversed, then, prices.printings, prices.eachByKey],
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
  // Which group each card falls under for the sort in use, so the list can
  // put a header bar between the groups (none if turned off in Settings)
  const headerOf = useCallback(
    (entry: CardEntry) => (headersOn ? headerFor(entry, sort, { printings: prices.printings }) : null),
    [headersOn, sort, prices.printings],
  );
  // Once the lookup arrives, save the missing details with the cards (once:
  // after that they have them, so there's nothing left to fill in)
  useEffect(() => {
    if (prices.fresh && fillDeckDetails(id, prices.fresh.printings)) setDeck(findDeck(id));
  }, [prices.fresh, deck]);   // eslint-disable-line react-hooks/exhaustive-deps


  // How many copies on the line of totals are not in your binders. It counts the same cards the rest of
  // the line counts: the ones showing (this tab, this search, "Game Changers only"), plus the commanders
  // when they are counted too (not while searching or on "Game Changers only").
  const notInBindersCount = useMemo(() => {
    const counted = searching || onlyGameChangers || ownFilter !== 'all' ? entries : [...entries, ...commandEntries];
    return counted.reduce((sum, { card }) => (isMissing(card) === 'card' ? sum + cardCount(card) : sum), 0);
  }, [entries, commandEntries, searching, onlyGameChangers, ownFilter, isMissing]);

  // How many copies each choice in the "Show" box would show (this tab; the commanders too on the main deck, since the
  // line of totals counts them in "not in your binders")
  const ownNumbers = useMemo(
    () => ownCounts([...allEntries, ...commandEntries].map((entry) => entry.card), (card) => isMissing(card), cardCount),
    [allEntries, commandEntries, isMissing],
  );

  // Copies of a printing the deck holds beyond what you own are split off as
  // their own entry (so each can have its own border). Done whenever the deck
  // or what you own changes; nothing changes when it's already tidy.
  useEffect(() => {
    if (!deck) return;
    const tidy = normalizeOwnership(deck.cards, owned);
    if (tidy !== deck.cards) { setDeckCards(id, tidy); setDeck(findDeck(id)); }
  }, [deck, owned]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The cards banned in this deck's format (asked from Scryfall once): they
  // get a black "BANNED" slash across their picture
  const isBannedHere = useBanned(format.code);

  // Every time this page comes into view: read the deck again (and what you own)
  useFocusEffect(useCallback(() => { setDeck(findDeck(id)); setOwned(loadOwned()); }, [id]));

  // Is anything not in the account yet? Every change is kept on this device
  // straight away; logged in, a copy goes to the account a moment later (see
  // useAutoSync.ts). Checked every 3 seconds, which needs no internet.
  const { serverSignedIn } = useAccount();
  const unsent = useChangesWaiting();

  // Tapping the check mark says where the deck is saved, or why it is not yet
  function explainSaved() {
    if (!serverSignedIn) showMessage('Saved', 'Saved on this device.');
    else if (unsent) showMessage('Not in your account yet', 'Saved on this device. It goes to your account in a moment (or when the internet is back).');
    else showMessage('Saved', 'Saved on this device and in your account.');
  }

  // The header: the deck's name with a check mark beside it (green: saved;
  // red: saved on this device only for now), then the Binders / Lists / Decks
  // switch and Help
  useLayoutEffect(() => {
    navigation.setOptions({
      title: deck?.name ?? 'Deck',
      headerTitle: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <SymbolText style={{ color: colors.text, fontSize: FONT.heading, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{deck?.name ?? 'Deck'}</SymbolText>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={explainSaved}
                     accessibilityLabel={unsent ? 'Not in your account yet' : 'Saved'}>
            <Ionicons name="checkmark-circle" size={20} color={unsent ? colors.error : colors.success} />
          </Pressable>
        </View>
      ),
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ShelfSwitch current="decks" />
        </View>
      ),
    });
  }, [navigation, deck?.name, colors, unsent, serverSignedIn, id]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The card to add, as the deck saves it. If you own just one printing of the
  // card, that's the printing used (with "only my binders" on, the first one
  // you own); otherwise the first printing Scryfall gives for the name (which
  // is dashed red if you own the card in another printing: you pick one).
  async function cardToAdd(name: string, ownedOnly: boolean): Promise<DeckCard> {
    const mine = loadOwned().get(name.trim().toLowerCase());
    if (mine && (mine.length === 1 || (ownedOnly && mine.length > 0))) {
      const have = mine[0].card;
      return { ...have, added: new Date().toISOString(), ...costAndTypeOf(have) };
    }
    const print = await loadOneCard(cardByNamePath(name, true));
    return {
      name: print.name,
      set: print.set,
      number: print.collector_number,
      face: 0,
      image: imageFor(print, 0, ['normal', 'large']) ?? CARD_BACK,
      added: new Date().toISOString(),
      extra: { ...detailsOf(print), 'Color identity': identityNote(print) },
      ...costAndType(print, 0),
    };
  }

  // Warn if the card is banned in this format, then if the deck has as many
  // copies of it as the format allows (unless it's a basic land, a
  // snow-covered basic or Wastes). True to go ahead and add it.
  async function okToAdd(name: string): Promise<boolean> {
    // Nothing is checked for the maybe board: it's only for thinking about cards
    if (shownZone === 'maybe') return true;
    const format = deckFormat(deck!.format);
    if (await isBanned(format.code, name)) {
      const sure = await askYesNo(`${name} is banned`, `${name} is banned in ${format.name}. Are you sure you want to add it?`, 'Add anyway', 'Cancel');
      if (!sure) return false;
    }
    const have = copiesOf(findDeck(id), name);
    if (have < format.copyLimit || skipsCopyWarning(name)) return true;
    const why = format.copyLimit === 1
      ? `${format.name} decks are singleton: one copy of each card. (A few cards allow more.)`
      : `${format.name} decks allow up to ${format.copyLimit} copies of a card. (A few cards allow more.)`;
    return askYesNo(`${name} is already in this deck`, `The deck has ${have} ${have === 1 ? 'copy' : 'copies'}. ${why}`, 'Add anyway', 'Cancel');
  }

  // A "+" in the search: warn if the deck has as many as its format allows,
  // then add one copy
  async function add(name: string, ownedOnly: boolean) {
    if (!deck || busy.current) return;
    busy.current = true;
    try {
      if (!(await okToAdd(name))) return;
      const card = await cardToAdd(name, ownedOnly);
      addCardToDeck(id, card, shownZone);
      setDeck(findDeck(id));
      // The drop-down closes and the box empties once a card is added: type again to add another
      setAddOpen(false);
      setFilter('');
      setNote(`Added ${card.name}${shownZone === 'side' ? ' to the sideboard' : shownZone === 'maybe' ? ' to the maybe board' : ''}.`);
    } catch (err) {
      showMessage('Couldn\'t add the card', (err as Error).message);
    } finally {
      busy.current = false;
    }
  }

  // One more or one fewer copy of the card at this spot, the same as in a
  // list. "−" on the last copy is a delete (it asks first).
  function changeCopies(index: number, step: number) {
    const card = deck?.cards[index];
    if (!card) return;
    const count = cardCount(card);
    if (step < 0 && count === 1) { confirmDelete(index); return; }
    const now = Math.min(MAX_COPIES, count + step);
    if (now === count) return;
    setDeckCardCount(id, index, now);
    setDeck(findDeck(id));
    announce(`${now} ${now === 1 ? 'copy' : 'copies'} of ${card.name}.`);
  }

  /* ----- Dropping a picture from another website (computers) ----- */

  // Let go anywhere over the cards and the card is added: one more copy if
  // that exact printing is already in the deck, otherwise at the end. (After
  // the same warning about too many copies as the "+".) The view shows it
  // wherever the sort in use puts it, scrolls to it, and highlights it for a
  // moment.
  const listAreaRef = useRef<ComponentRef<typeof View>>(null);
  const [dropOver, setDropOver] = useState(false);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [addedNote, setAddedNote] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function flash(key: string, text: string) {
    setFlashKey(key);
    setAddedNote(text);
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
      showMessage('Couldn\'t add that', 'That isn\'t a card picture from Scryfall or EDHREC.');
      return;
    }
    if (!deck || busy.current) return;
    busy.current = true;
    try {
      const print = await loadOneCard(lookup.path);
      const face = isDoubleSided(print) ? lookup.face : 0;
      const card: DeckCard = { ...binderCardFrom(print, lookup.face), ...costAndType(print, face) };
      if (!(await okToAdd(card.name))) return;
      const current = findDeck(id);
      if (!current) return;
      const index = current.cards.findIndex((existing) => samePrinting(existing, card) && zoneOf(existing) === shownZone);
      addCardToDeck(id, card, shownZone);
      setDeck(findDeck(id));
      flash(String(index >= 0 ? index : current.cards.length), `✓ Added ${card.name}${index >= 0 ? ' (one more copy)' : ''}`);
      announce(`Added ${card.name}${index >= 0 ? ', one more copy' : ''}.`);
    } catch (err) {
      showMessage('Couldn\'t add the card', (err as Error).message);
    } finally {
      busy.current = false;
    }
  }

  /* ----- The command zone, and moving cards between the lists ----- */

  // Open the search window for a command zone spot (the signature spell
  // waits for an Oathbreaker)
  function openSlot(slot: 0 | 1) {
    if (!slotQuery(format, slot, commandCard(findDeck(id), 0))) {
      showMessage('Choose your Oathbreaker first', 'The signature spell has to fit the Oathbreaker\'s colors.');
      return;
    }
    setSlotSearch(slot);
  }

  // Put a card in a spot. If the spot is the first one and a second card
  // already sits in the second spot, check that card still fits the new first
  // card; if not, ask before moving it back into the main deck (and cancel
  // the change if the answer is no). "from" is where the card is in the deck
  // already, or leave it out for a new card.
  async function placeInSlot(slot: 0 | 1, card: DeckCard, print: ScryfallCard, from?: number) {
    const now = findDeck(id);
    if (!now) return;
    const second = commandCard(now, 1);
    if (slot === 0 && second) {
      const newFirst: DeckCard = { ...card, extra: { ...card.extra, ...zoneExtraOf(print) } };
      if (!(await allowedInSlot(format, 1, newFirst, second.name))) {
        const yes = await askYesNo(`${second.name} doesn't go with ${card.name}`,
          `${second.name} can't stay in the command zone with ${card.name}. It moves back into the main deck.`, 'Move it back', 'Cancel');
        if (!yes) return;
        const again = findDeck(id)!;
        moveToMain(id, again.cards.indexOf(commandCard(again, 1)!));
      }
    }
    // (Moving a card back may have shifted the card's place in the deck, so find it again)
    const current = findDeck(id)!;
    const spot = from === undefined ? undefined : current.cards.findIndex((c) => samePrinting(c, now.cards[from]) && zoneOf(c) === zoneOf(now.cards[from]));
    placeInCommandZone(id, slot, card, spot === undefined || spot < 0 ? undefined : spot, zoneExtraOf(print));
    setDeck(findDeck(id));
  }

  // A card was picked in a spot's search window
  async function chooseForSlot(slot: 0 | 1, print: ScryfallCard) {
    setSlotSearch(null);
    if (busy.current) return;
    busy.current = true;
    try {
      const card = deckCardFromPrint(print);
      await placeInSlot(slot, card, print);
      setNote(`${card.name} is your ${slotName(format, slot, commandCard(findDeck(id), 0)).toLowerCase()}.`);
    } catch (err) {
      showMessage('Couldn\'t choose the card', (err as Error).message);
    } finally {
      busy.current = false;
    }
  }

  // "Make commander" in a card's window (Make Oathbreaker or Make signature
  // spell in Oathbreaker): the card goes in the spot it fits, if the format
  // allows it there. A spot that already has a card asks first.
  async function makeCommander(index: number) {
    const card = deck!.cards[index];
    setMenuIndex(null);
    if (busy.current) return;
    busy.current = true;
    try {
      const print = await loadOneCard(cardBySetPath(card.set, card.number));
      const first = commandCard(findDeck(id), 0);
      const types = (print.type_line ?? print.card_faces?.[0]?.type_line ?? '').toLowerCase();
      let slot: 0 | 1;
      if (format.command?.kind === 'oathbreaker') slot = types.includes('planeswalker') ? 0 : 1;
      else if (first && secondSpotShows(format, first) && !commandCard(findDeck(id), 1)) slot = 1;
      else slot = 0;
      if (slot === 1 && format.command?.kind === 'oathbreaker' && !first) {
        showMessage('Choose your Oathbreaker first', 'The signature spell has to fit the Oathbreaker\'s colors.');
        return;
      }
      if (!(await allowedInSlot(format, slot, first, card.name))) {
        showMessage('Not allowed there', `${card.name} can't be your ${slotName(format, slot, first).toLowerCase()}. ${slotHint(format, slot, first)}.`);
        return;
      }
      const old = commandCard(findDeck(id), slot);
      if (old) {
        const yes = await askYesNo(`Replace ${old.name}?`,
          `${card.name} becomes your ${slotName(format, slot, first).toLowerCase()}, and ${old.name} goes back into the main deck.`, 'Replace', 'Cancel');
        if (!yes) return;
      }
      await placeInSlot(slot, card, print, index);
      setNote(`${card.name} is your ${slotName(format, slot, commandCard(findDeck(id), 0)).toLowerCase()}.`);
    } catch (err) {
      showMessage('Couldn\'t move the card', (err as Error).message);
    } finally {
      busy.current = false;
    }
  }

  // "Move to deck" on a spot: the card goes back into the main deck. Taking out
  // the first card also takes out the second (it needs a commander): ask first.
  async function moveSlotToDeck(slot: 0 | 1) {
    const now = findDeck(id);
    const card = commandCard(now, slot);
    if (!now || !card) return;
    const second = slot === 0 ? commandCard(now, 1) : undefined;
    if (second) {
      const yes = await askYesNo(`Move ${card.name} back into the deck?`, `${second.name} moves back too, since it needs it.`, 'Move both', 'Cancel');
      if (!yes) return;
      moveToMain(id, now.cards.indexOf(second));
    }
    const again = findDeck(id)!;
    moveToMain(id, again.cards.indexOf(commandCard(again, slot)!));
    setDeck(findDeck(id));
  }

  // "Move to ..." in a card's window: the card goes to the main deck, the
  // sideboard or the maybe board. Only a move INTO the main deck can go over
  // its size limit, and that asks first ("Add anyway" does it).
  async function moveCardTo(index: number, where: 'main' | 'side' | 'maybe') {
    const card = deck?.cards[index];
    setMenuIndex(null);
    if (!card) return;
    if (!(await okToMove(where, cardCount(card), card.name))) return;
    if (where === 'main') moveToMain(id, index); else moveToZone(id, index, where);
    setDeck(findDeck(id));
    announce(`${card.name} is now ${ZONE_WORDS[where]}.`);
  }

  // Moving into the main deck: would it be over the format's limit? If so ask
  // first (true to go ahead)
  async function okToMove(where: 'main' | 'side' | 'maybe', more: number, what: string): Promise<boolean> {
    if (where !== 'main' || !deck) return true;
    const over = overLimitIfAdded(findDeck(id) ?? deck, format, more);
    if (!over) return true;
    return askYesNo('Over the limit', `Moving ${what} into the main deck would make it ${over.total} cards. A ${format.name} deck has at most ${over.limit}.`, 'Add anyway', 'Cancel');
  }

  // Move every selected card to one place
  async function movePicked(where: 'main' | 'side' | 'maybe') {
    if (!deck || !selection.selecting) return;
    const spots = [...selection.keys].map(Number).filter((i) => deck.cards[i]);
    const copies = spots.reduce((sum, i) => sum + cardCount(deck.cards[i]), 0);
    if (!(await okToMove(where, copies, `${spots.length} cards`))) return;
    // Move from the last spot to the first so the spots still to move don't shift
    for (const spot of [...spots].sort((a, b) => b - a)) {
      if (where === 'main') moveToMain(id, spot); else moveToZone(id, spot, where);
    }
    setDeck(findDeck(id));
    selection.clear();
    announce(`${spots.length} cards are now ${ZONE_WORDS[where]}.`);
  }

  // Delete every selected card from the deck (the bar has already asked)
  function deletePicked() {
    if (!deck) return;
    const spots = [...selection.keys].map(Number).filter((i) => deck.cards[i]);
    for (const spot of [...spots].sort((a, b) => b - a)) setDeckCardCount(id, spot, 0);
    setDeck(findDeck(id));
    selection.clear();
    announce(`Deleted ${spots.length} cards.`);
  }

  // Is the card whose window is open allowed in the command zone? The "Make
  // commander" button (Make Oathbreaker / Make signature spell) only shows when
  // it is. The spot it would go in is worked out the same way as when the button
  // is pressed; the answer comes from the same Scryfall search that fills the
  // spot's own search window, and is remembered, so reopening a card is instant.
  const [canMake, setCanMake] = useState(false);
  const allowedCache = useRef(new Map<string, boolean>());
  useEffect(() => {
    setCanMake(false);
    const card = menuIndex !== null ? deck?.cards[menuIndex] : undefined;
    if (!deck || !card || !format.command || zoneOf(card) !== 'main') return undefined;
    const first = commandCard(deck, 0);
    const types = (card.typeLine ?? '').toLowerCase();
    let slot: 0 | 1 | null;
    if (format.command.kind === 'oathbreaker') {
      slot = types.includes('planeswalker') ? 0 : /instant|sorcery/.test(types) ? 1 : null;
      if (slot === 1 && !first) slot = null;   // the signature spell waits for an Oathbreaker
    } else {
      slot = first && secondSpotShows(format, first) && !commandCard(deck, 1) ? 1 : 0;
    }
    if (slot === null) return undefined;
    const key = `${format.code}|${slot}|${first?.name ?? ''}|${first?.extra?.Pairing ?? ''}|${card.name}`;
    const known = allowedCache.current.get(key);
    if (known !== undefined) { setCanMake(known); return undefined; }
    let stale = false;
    allowedInSlot(format, slot, first, card.name)
      .then((ok) => { allowedCache.current.set(key, ok); if (!stale) setCanMake(ok); })
      .catch(() => { /* couldn't ask: the button just doesn't show */ });
    return () => { stale = true; };
  }, [menuIndex, deck, format]);

  // A version that never changes between redraws, for the rows
  const copiesRef = useRef(changeCopies);
  copiesRef.current = changeCopies;
  const onCopies = useCallback((key: string, step: number) => copiesRef.current(Number(key), step), []);

  // "Delete from deck": ask, then take the card out
  async function confirmDelete(index: number) {
    const card = deck!.cards[index];
    setMenuIndex(null);
    const yes = await askYesNo(`Delete ${card.name}?`, `Take it out of ${deck!.name}.`, 'Yes, delete', 'No');
    if (!yes) return;
    setDeckCardCount(id, index, 0);
    setDeck(findDeck(id));
  }

  // The window's printing choices: a tap on one of the printings you own
  // switches as many copies of the card as you own of it. If copies are left
  // over, the window stays open for them (tap Done to stop); once every copy
  // has switched, it closes.
  function pickPrinting(print: OwnedPrint) {
    if (!deck || menuIndex === null) return;
    const before = deck.cards[menuIndex];
    const done = assignPrinting(deck.cards, menuIndex, print, owned);
    if (!before || !done) return;
    setDeckCards(id, done.cards);
    setDeck(findDeck(id));
    announce(`${before.name} now uses ${print.card.set.toUpperCase()} number ${print.card.number}.`);
    if (done.all) { setMenuIndex(null); return; }
    const left = done.cards.findIndex((c) => c.name === before.name && samePrinting(c, before) && zoneOf(c) === zoneOf(before));
    setMenuIndex(left >= 0 ? left : null);
  }

  // "Add to a binder/list" (a card you don't own): close this window, then open
  // the choice of a binder or a list. (iPhones can't open one pop-up while
  // another is still fading away, so there it waits a moment.)
  function addToCollection(index: number) {
    setMenuIndex(null);
    setTimeout(() => setAddingIndex(index), Platform.OS === 'ios' ? 350 : 0);
  }

  // The card is now in a binder or on a list. It stays in the deck; what you
  // own is read again, so a card that's now in a binder loses its red border.
  function addedToCollection(addedNote: string) {
    setOwned(loadOwned());
    setAddingIndex(null);
    setNote(addedNote);
    announce(addedNote);
  }

  if (!usingBinders) return <Redirect href="/binders" />;
  // No such deck (deleted, or a wrong address)
  if (!deck) {
    return (
      <View style={styles.missing}>
        <Text style={[styles.missingText, { color: colors.muted }]}>This deck isn't here (it may have been deleted).</Text>
      </View>
    );
  }

  // Why the deck isn't legal (too many cards, or banned cards in it): empty if nothing is wrong
  const problems = deckProblems(deck, format, isBannedHere);
  // Which cards break a rule of the format (they get a teal border and a "!"), and the deck's color identity
  const breaks = cardBreaks(deck, format, isBannedHere);
  const identity = deckIdentity(deck, format);

  // The Deck check: a pop-up listing what is wrong, rule by rule, with the cards
  function openDeckCheck() {
    const check = deckCheck(deck!, format, isBannedHere);
    // (A line break, written once here: String.fromCharCode(10))
    const br = String.fromCharCode(10);
    const lines: string[] = [];
    if (check.size.length > 0) lines.push(`Size: ${check.size.join('; ')}`);
    for (const rule of check.rules) lines.push(`${rule.text}:${br}${rule.cards.map((name) => `  • ${name}`).join(br)}`);
    const tail = 'Cards on the Maybe board are not checked.';
    showMessage(
      lines.length > 0 ? 'Deck check: something is off' : 'Deck check: all good',
      lines.length > 0
        ? `${lines.join(br + br)}${br}${br}Cards that break a rule have a teal border and a "!". ${tail} A few real cards are allowed more copies than the format says, so check those yourself.`
        : `No banned cards, no extra copies${format.command ? ", and nothing outside the commander's colors" : ''} in this ${format.name} deck. ${tail}`,
    );
  }
  // The chip that opens it: just a mark, a green check when no rule is broken and a red X when something needs a look
  // (the button stays the same small size; the count is in the pop-up and in the screen reader's label). The Stats
  // chip and the deck's color identity sit beside it (Commander-style decks with a commander chosen)
  const brokenCount = breaks.size;
  const checkRow = (
    <View style={styles.chipRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Deck check: ${brokenCount > 0 ? `${brokenCount} ${brokenCount === 1 ? 'card breaks' : 'cards break'} a rule` : 'no rules broken'}. Tap to see.`}
                 onPress={openDeckCheck}
                 style={[styles.bracketChip, { borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 9 }]}>
        <Ionicons name={brokenCount > 0 ? 'close' : 'checkmark'} size={18} color={brokenCount > 0 ? colors.error : colors.success} />
      </Pressable>
      {/* The Deck stats chip, right beside Deck check: this deck's numbers and the tokens it needs (opens its own screen; Back returns here) */}
      <Pressable accessibilityRole="button" accessibilityLabel="Deck stats: this deck's numbers and the tokens it needs"
                 onPress={() => router.push(`/binders/deckstats/${id}` as never)}
                 style={[styles.bracketChip, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Ionicons name="stats-chart-outline" size={16} color={colors.muted} />
        <Text style={[styles.bracketText, { color: colors.text }]}>Stats</Text>
      </Pressable>
      {identity ? (
        <View accessible accessibilityLabel={`Color identity: ${identity.length > 0 ? identity.join(' ') : 'colorless'}`} style={styles.identityDots}>
          <ManaCost cost={(identity.length > 0 ? identity : ['C']).map((l) => `{${l}}`).join('')} size={16} />
        </View>
      ) : null}
    </View>
  );

  const menuCard = menuIndex !== null ? deck.cards[menuIndex] : undefined;
  // The cards on either side of the open one, in the order showing (for swiping in its window).
  // A commander is not in that list, so it has no neighbours and swiping does nothing there.
  const around = neighbourKeys(entries, menuIndex === null ? null : String(menuIndex));
  const addingCard = addingIndex !== null ? deck.cards[addingIndex] : undefined;
  // The printings you own that this card could switch to
  const menuChoices = menuIndex !== null ? choicesFor(deck.cards, menuIndex, owned) : [];

  // The "Show" box: a drop-down like the Card Finder's. It turns orange while a choice other than "All cards" is on.
  const ownOn = ownFilter !== 'all';
  const ownLabel = OWN_FILTERS.find((f) => f.id === ownFilter)?.label ?? '';
  const ownChip = (
    <>
      <PickerButton
        accessibilityLabel={`Show: ${ownLabel}`}
        onPress={setOwnAnchor}
        style={styles.ownChip}
        boxStyle={[styles.ownBox, ownOn && { backgroundColor: colors.accent, borderColor: colors.accent }]}
      >
        <Text style={[styles.bracketText, { color: ownOn ? colors.accentText : colors.text }]} numberOfLines={1}>Show: {ownLabel}</Text>
      </PickerButton>
      {ownAnchor && (
        <PickerSheet
          title="Show"
          anchor={ownAnchor}
          items={OWN_FILTERS}
          current={OWN_FILTERS.find((f) => f.id === ownFilter)}
          keyOf={(f) => f.id}
          labelOf={(f) => `${f.label}, ${ownNumbers[f.id]}`}
          renderRow={(f) => (
            <View>
              <SheetRowText text={f.label} bold={f.id === ownFilter} />
              <SheetRowText text={`${f.about} (${ownNumbers[f.id]})`} muted size={FONT.caption} />
            </View>
          )}
          onPick={(f) => { setOwnAnchor(null); setOwnFilter(f.id); }}
          onClose={() => setOwnAnchor(null)}
        />
      )}
    </>
  );

  // The power bracket button (and the Game Changers filter), shown in the list's top part under the command zone
  const bracketRow = (
    <View style={styles.chipRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Power bracket: ${bracket ? bracketText(bracket) : 'not rated'}${gameChangers > 0 ? `, ${gameChangers} Game Changers` : ''}. Tap to change.`}
                     onPress={() => setPicking(true)}
                     style={[styles.bracketChip, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Ionicons name="flame-outline" size={16} color={bracket ? colors.accent : colors.muted} />
            <Text style={[styles.bracketText, { color: bracket ? colors.text : colors.muted }]}>
              {bracket ? bracketText(bracket) : 'Set power bracket'}
              {gameChangers > 0 ? ` · ${gameChangers} Game Changer${gameChangers === 1 ? '' : 's'}` : ''}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.muted} />
          </Pressable>
          {/* Show just the Game Changer cards (only offered when the deck has some, or while it's on) */}
          {(gameChangers > 0 || onlyGameChangers) && (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: onlyGameChangers }}
                       accessibilityLabel={onlyGameChangers ? 'Showing only Game Changers. Tap to show every card.' : 'Show only Game Changers'}
                       onPress={() => setOnlyGameChangers((on) => !on)}
                       style={[styles.bracketChip, { borderColor: onlyGameChangers ? colors.gameChanger : colors.border, backgroundColor: onlyGameChangers ? colors.gameChanger : colors.surface }]}>
              <Ionicons name="star" size={14} color={onlyGameChangers ? '#1a1206' : colors.gameChanger} />
              <Text style={[styles.bracketText, { color: onlyGameChangers ? '#1a1206' : colors.text }]}>Game Changers only</Text>
            </Pressable>
          )}
          {ownChip}
          </View>
  );

  return (
    // The keyboard pushes everything up instead of covering the search bar
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                          keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      {/* The search bar for adding cards (its drop-down floats over the
          cards below), and the List / Grid switch with the sort and the
          download button */}
      <View style={styles.top}>
        {/* The search bar and the buttons under it. While cards are selected, the floating bar covers them (nothing moves). */}
        <View style={styles.searchArea}>
        <DeckSearchBar
          mode={searchMode} onMode={setSearchMode}
          filter={filter} onFilter={(value) => { setFilter(value); setPulseKey(null); }} onSubmit={goToFound}
          open={addOpen} onOpenChange={setAddOpen}
          onAdd={add} note={note}
        />
        <ViewSwitch
          mode={mode} sort={sort} reversed={reversed} onSort={chooseDeckSort} then={then} onThen={chooseDeckThen} modes={['list', 'grid']} onView={setListViewMode}
          extras={(
            // Import a decklist into this deck, and download the deck (.CSV, .TXT or copy)
            <>
              <ToolButton icon="cloud-upload-outline" label={`Import a decklist into ${deck.name}`} onPress={() => setImporting(true)} />
              <ToolButton icon="qr-code-outline" label={`Share ${deck.name}`} onPress={() => setSharing(true)} />
              <ToolButton icon="chatbubbles-outline" label={`Chat assistant and ${deck.name}`} onPress={() => setChatting(true)} />
              <ToolButton icon="download-outline" label={`Download ${deck.name}`} onPress={() => setDownloading(true)} />
              <ToolButton icon="cart-outline" label={`Cards to get for ${deck.name}`} onPress={() => setShopping(true)} />
            </>
          )}
        />
          {selection.selecting && (
            <SelectionCover>
        {selection.selecting && (
          <SelectionBar
            count={selection.keys.size}
            options={(['main', 'side', 'maybe'] as const)
              .filter((w) => w !== shownZone && (w !== 'side' || format.sideboard > 0))
              .map((w) => ({ id: w, label: ZONE_NAMES[w] }))}
            onMove={(w) => movePicked(w as 'main' | 'side' | 'maybe')}
            onDelete={deletePicked}
            onCancel={selection.clear}
            deleteWords={`They will be taken out of ${deck.name}.`}
          />
        )}
            </SelectionCover>
          )}
        </View>
        {/* Switch between the main deck, the sideboard (formats that have one) and the maybe board.
*/}
        <View style={[styles.tabs, { borderBottomColor: colors.border }]} accessibilityRole="tablist">
          {(format.sideboard > 0 ? (['main', 'side', 'maybe'] as const) : (['main', 'maybe'] as const)).map((which) => {
            const count = deck.cards.filter((c) => zoneOf(c) === which).reduce((sum, c) => sum + cardCount(c), 0);
            const chosen = shownZone === which;
            return (
              <Pressable key={which} accessibilityRole="tab" accessibilityState={{ selected: chosen }}
                         onPress={() => { setTab(which); selection.clear(); setPulseKey(null); }}
                         style={({ pressed }) => [styles.tab, { borderBottomColor: chosen ? colors.accent : 'transparent' }, pressed && { opacity: 0.6 }]}>
                <Text style={[styles.tabText, { color: chosen ? colors.text : colors.muted }]}>
                  {which === 'main' ? `Main deck ${count}` : which === 'side' ? `Sideboard ${count} of ${format.sideboard}` : `Maybe ${count}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* THE CARDS, with a picture dragged over them outlined */}
      <View ref={listAreaRef} style={styles.listArea} collapsable={false}>
        <CardList
          entries={entries}
          flashKey={flashKey}
          pulseKey={pulseKey}
          onPulseEnd={() => setPulseKey(null)}
          mode={mode}
          width={contentWidth}
          onPick={(key) => {
            if (selection.selecting) selection.toggle(key); else setMenuIndex(Number(key));
          }}
          onLongPick={selection.press}
          selectedKeys={selection.keys}
          onCopies={onCopies}
          across={across}
          prices={prices}
          headerOf={headerOf}
          missing={isMissing}
          banned={(card) => isBannedHere(card.name)}
          broken={(_card, key) => breaks.has(Number(key))}
          gameChanger={hasBrackets(format.code) ? (card) => isGameChanger(card.name) : undefined}
          warn={problems.length > 0 ? problems.join(', ') : undefined}
          // THE COMMAND ZONE (formats that have one) is the top of the list, so it scrolls up out of the way, and
          // the commanders are counted in the line of totals
          header={(
              <View>
                {/* The command zone, with the power bracket button right under it, then the Deck check */}
                {format.command && (
                  <CommandZone deck={deck} onChoose={openSlot} onOpenCard={setMenuIndex} onMoveToDeck={moveSlotToDeck} missing={isMissing} banned={isBannedHere} gameChanger={hasBrackets(format.code) ? isGameChanger : undefined} />
                )}
                {/* The bracket row (with the "Show" box in it), or, for a format without brackets, the "Show" box on its own */}
                {hasBrackets(format.code) ? bracketRow : <View style={styles.chipRow}>{ownChip}</View>}
                {checkRow}
              </View>
            )}
          // (With "Game Changers only" on, the line counts just the cards shown: the commander is left out)
          alsoCounted={onlyGameChangers || ownOn ? [] : commandEntries}
          // The format, at the end of the line of totals (and how many cards aren't in your binders, and the card just dropped)
          note={[format.name, !onlyGameChangers && !ownOn && deck.cards.some((c) => c.zone === 'command') ? `${deck.cards.filter((c) => c.zone === 'command').length} in command zone, included` : '', addedNote].filter(Boolean).join(' · ')}
          // The red "7 not in your binders" at the end of the line: tap it to show just those cards
          noteAction={notInBindersCount > 0 ? { text: `${notInBindersCount} not in your binders`, onPress: () => setOwnFilter('card') } : undefined}
          searchOf={searching || ownOn ? allEntries.length : undefined}
          // No cards yet (or none matching the search): the shared panel
          empty={onlyGameChangers && !searching ? (
            <EmptyState icon="star-outline" title="No Game Changers here" text="None of the cards in this list is a Game Changer. Tap Game Changers only to show every card again." />
          ) : ownOn && !searching ? (
            <EmptyState icon="checkmark-circle-outline"
                        title={ownFilter === 'card' ? 'You own every card in this tab' : ownFilter === 'printing' ? 'Every card here is a version you own' : 'You own every card and version here'}
                        text="No card in this list has a red border. Tap Show all cards to see them again."
                        actionLabel="Show all cards" onAction={() => setOwnFilter('all')} />
          ) : searching ? (
            <EmptyState icon="search" title="No cards match" text={`None of the ${cardCountText(allEntries.length)} match "${filter.trim()}".`}
                        actionLabel="Clear search" onAction={() => { setFilter(''); setPulseKey(null); }} />
          ) : shownZone === 'side' ? (
            <EmptyState icon="layers-outline" title="No sideboard cards yet" text="The sideboard is empty. Flip the switch to Add, search for a card and tap the + on it, or move a card here from its window." />
          ) : shownZone === 'maybe' ? (
            <EmptyState icon="help-circle-outline" title="Nothing on the maybe board" text="Cards you are only thinking about go here, and scanned cards land here. They do not count towards the size, legality, bracket or price of the deck." />
          ) : (
            <EmptyState icon="albums-outline" title="No cards yet" text="Flip the switch to Add, search for a card and tap the + on it." />
          )}
        />
        {dropOver && <View pointerEvents="none" style={[styles.dropOutline, { borderColor: colors.accent }]} />}
      </View>

      {/* While the Add drop-down is open, an invisible cover over everything
          below the bar: tapping anywhere closes the drop-down */}
      {searchMode === 'add' && addOpen && (
        <Pressable accessibilityLabel="Close the card search" style={styles.cover} onPress={() => setAddOpen(false)} />
      )}

      {/* THE CARD SCREEN: its picture (tap it to open the card in the Card
          Finder), how many copies, Open in Card Finder, then the deck's own
          buttons (command zone, sideboard, add to a binder or list, delete),
          and the rules folded away (see CardScreen.tsx) */}
      {menuCard && menuIndex !== null && (
        <CardScreen
          card={menuCard}
          where={{ kind: 'deck', name: deck?.name ?? '' }}
          copies={zoneOf(menuCard) === 'command' ? undefined : {
            count: cardCount(menuCard), max: MAX_COPIES,
            lessLabel: cardCount(menuCard) > 1 ? 'One fewer copy' : 'Delete from deck',
            onLess: () => changeCopies(menuIndex, -1),
            onMore: () => changeCopies(menuIndex, 1),
          }}
          onChange={(edit) => { updateDeckCard(id, menuIndex, edit); setDeck(findDeck(id)); }}
          onOpenFinder={() => { const card = menuCard; const spot = menuIndex; setMenuIndex(null); router.push(finderLinkFor(id, spot, card) as never); }}
          onClose={() => setMenuIndex(null)}
          onNext={around.next !== undefined ? () => setMenuIndex(Number(around.next)) : undefined}
          onPrev={around.prev !== undefined ? () => setMenuIndex(Number(around.prev)) : undefined}
          actions={[
            /* The command zone: put this card in its spot (or take it back out) */
            ...(format.command && zoneOf(menuCard) === 'main' && canMake ? [{
              label: format.command.kind === 'oathbreaker'
                ? ((menuCard.typeLine ?? '').includes('Planeswalker') ? 'Make Oathbreaker' : 'Make signature spell')
                : 'Make commander',
              // (the small word under the icon: Oathbreaker, Signature (spell), Background or Commander)
              short: format.command.kind === 'oathbreaker'
                ? ((menuCard.typeLine ?? '').includes('Planeswalker') ? 'Oathbreaker' : 'Signature')
                : (menuCard.typeLine ?? '').includes('Background') ? 'Background' : 'Commander',
              icon: 'star-outline' as const, onPress: () => makeCommander(menuIndex),
            }] : []),
            /* Moving between the main deck, the sideboard (formats that have one) and the maybe board: one button for each place the card isn't in */
            ...(zoneOf(menuCard) !== 'command'
              ? (['main', 'side', 'maybe'] as const)
                .filter((where) => where !== zoneOf(menuCard) && (where !== 'side' || format.sideboard > 0))
                .map((where) => ({ label: `Move to ${ZONE_NAMES[where].toLowerCase()}`, short: where === 'maybe' ? 'Maybe' : ZONE_NAMES[where], icon: (where === 'main' ? 'arrow-up-outline' : where === 'side' ? 'arrow-down-outline' : 'help-circle-outline') as 'arrow-up-outline', onPress: () => moveCardTo(menuIndex, where) }))
              : []),
            ...(zoneOf(menuCard) === 'command'
              ? [{ label: 'Move to main deck', short: 'Main deck', icon: 'arrow-up-outline' as const, onPress: () => { const slot = menuCard.slot ?? 0; setMenuIndex(null); moveSlotToDeck(slot); } }] : []),
            /* A card you don't own (a solid red border), or a printing or finish (say foil) you don't own (a dashed border): add it to a binder (you own it, it's just not in your collection yet) or a list (a wishlist) */
            ...(marks.get(menuCard) === 'card' || marks.get(menuCard) === 'printing'
              ? [{ label: 'Add to a binder/list', short: 'Add', picture: BINDER_ICON, plus: true, onPress: () => addToCollection(menuIndex) }] : []),
            { label: 'Delete from deck', short: 'Delete', icon: 'trash-outline' as const, kind: 'danger' as const, onPress: () => confirmDelete(menuIndex) },
          ]}
        >
          {/* The printings you own of this card (a dashed red border): tap one to use it */}
          {marks.get(menuCard) === 'printing' && menuChoices.length > 0 && (
            <View style={styles.printings}>
              <Text style={[styles.printingsText, { color: colors.text }]}>
                You don't own this exact version{menuCard.foil ? ' (foil)' : ''}, but you own other versions of the card. Tap one to use it{cardCount(menuCard) > 1 ? ` (it takes as many of the ${cardCount(menuCard)} copies as you own of it)` : ''}.
              </Text>
              <View style={styles.printRow}>
                {menuChoices.map(({ print, free }) => (
                  <Pressable key={print.key} accessibilityRole="button"
                             accessibilityLabel={`Use ${print.card.set.toUpperCase()} number ${print.card.number}, you own ${free}`}
                             onPress={() => pickPrinting(print)} style={({ pressed }) => [styles.printChoice, pressed && { opacity: 0.6 }]}>
                    <Image source={pictureSource(print.card.image)} style={styles.printPicture} contentFit="cover" />
                    <Text style={[styles.printLabel, { color: colors.muted }]} numberOfLines={1}>
                      {print.card.set.toUpperCase()} #{print.card.number}{print.card.foil ? ' foil' : ''}{free > 1 ? ` ×${free}` : ''}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Button label="Done" kind="secondary" onPress={() => setMenuIndex(null)} />
            </View>
          )}
        </CardScreen>
      )}

      {/* THE POWER BRACKET WINDOW: the five brackets, and "Not rated". Tapping one saves it and closes the window. */}
      {picking && (
        <PopupWindow title="Power bracket" onClose={() => setPicking(false)}
                     buttons={[{ label: 'Close', onPress: () => setPicking(false), kind: 'secondary' }]}>
          <View style={styles.bracketList}>
            {/* Game Changers in the deck limit the choices: the ones below the lowest allowed are greyed out */}
            {gameChangers > 0 && (
              <Text style={{ color: colors.muted, fontSize: FONT.small }}>
                This deck has {gameChangers} Game Changer{gameChangers === 1 ? '' : 's'} (the cards with a yellow border){lowestBracket(gameChangers) === 5 ? ', so it can only be Bracket 5.' : `, so it must be Bracket ${lowestBracket(gameChangers)} or higher.`}
              </Text>
            )}
            {/* The combo check: a line saying what was found (tap it when there are combos to see them) */}
            {comboOn && comboState && (
              comboState.status === 'done' && comboState.combos.length > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => setShowingCombos(true)}
                           accessibilityLabel={`${comboState.combos.length} two-card combo${comboState.combos.length === 1 ? '' : 's'} found, so it must be Bracket 4 or higher. Tap to see them.`}
                           style={[styles.comboLine, { borderColor: colors.accent }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.bracketOptionName, { color: colors.text }]}>{comboState.combos.length} two-card combo{comboState.combos.length === 1 ? '' : 's'} found</Text>
                    <Text style={{ color: colors.muted, fontSize: FONT.small }}>So it must be Bracket 4 or higher.</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.accent} />
                </Pressable>
              ) : (
                <View style={[styles.comboLine, { borderColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.bracketOptionName, { color: colors.text }]}>
                      {comboState.status === 'checking' ? 'Checking for combos…' : comboState.status === 'failed' ? "Couldn't check for combos" : 'No two-card combos found'}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: FONT.small }}>
                      {comboState.status === 'failed' ? 'Try again later. Nothing is blocked while we can\'t check.' : comboState.status === 'done' ? 'Checked with Commander Spellbook.' : ' '}
                    </Text>
                  </View>
                </View>
              )
            )}
            {/* Fast mana cards limit the choices too */}
            {fastMana > 0 && (
              <Text style={{ color: colors.muted, fontSize: FONT.small }}>
                This deck has {fastMana} fast mana card{fastMana === 1 ? '' : 's'}, so it must be Bracket {lowestBracket(0, fastMana)}{lowestBracket(0, fastMana) === 5 ? ' (the highest)' : ' or higher'}.
              </Text>
            )}
            {BRACKETS.map((b) => {
              const chosen = bracket === b.n;
              const allowed = bracketAllowed(b.n, gameChangers, fastMana, comboCount);
              return (
                <Pressable key={b.n} accessibilityRole="button" accessibilityState={{ selected: chosen, disabled: !allowed }}
                           accessibilityLabel={`Bracket ${b.n}, ${b.name}. ${b.about}${allowed ? '' : ' Not allowed with this deck\'s Game Changers, fast mana or combos.'}`}
                           disabled={!allowed}
                           onPress={() => { setDeckBracket(id, b.n); setDeck(findDeck(id)); setPicking(false); }}
                           style={[styles.bracketOption, { borderColor: chosen ? colors.accent : colors.border, backgroundColor: chosen ? colors.accent : 'transparent', opacity: allowed ? 1 : 0.4 }]}>
                  <Text style={[styles.bracketOptionName, { color: chosen ? colors.accentText : colors.text }]}>{b.n} · {b.name}</Text>
                  <Text style={{ color: chosen ? colors.accentText : colors.muted, fontSize: FONT.small }}>{b.about}</Text>
                </Pressable>
              );
            })}
            <Button label="Not rated" kind="secondary" disabled={gameChangers > 0 || fastMana > 0 || comboCount > 0} onPress={() => { setDeckBracket(id, undefined); setDeck(findDeck(id)); setPicking(false); }} />
          </View>
        </PopupWindow>
      )}

      {/* THE COMBO LIST: each two-card combo the check found (see components/decks/ComboList.tsx) */}
      {showingCombos && comboState && (
        <PopupWindow title="Two-card combos" onClose={() => setShowingCombos(false)}
                     buttons={[{ label: 'Close', onPress: () => setShowingCombos(false), kind: 'secondary' }]}>
          <ComboList combos={comboState.combos} />
        </PopupWindow>
      )}

      {/* The upload button: a pasted list, a link, or a file, added to this deck */}
      {importing && (
        <ImportCardsDialog
          title="Import a decklist"
          run={(imported) => importIntoDeck(id, imported)}
          onCancel={() => setImporting(false)}
          onDone={(summary: ImportSummary) => {
            setImporting(false);
            setDeck(findDeck(id));
            setOwned(loadOwned());
            if (summary.notFound.length > 0 || (summary.toMaybe ?? 0) > 0) showMessage('Import finished', summaryText(summary));
            else { setNote(summaryText(summary)); announce(summaryText(summary)); }
          }}
        />
      )}

      {/* The download button: a .CSV file, a .TXT file, or copy the list */}
      {/* The share button: a QR code that lets someone look at this deck */}
      {sharing && <ShareDialog kind="deck" id={id} name={deck.name} onClose={() => setSharing(false)} />}
      {/* The chat button: let a chat assistant change this deck, set its rules for chat, and undo what it changed */}
      {chatting && <DeckChatDialog deckId={id} name={deck.name} onClose={() => setChatting(false)} onDeckChanged={() => setDeck(findDeck(id))} />}

      {shopping && (
        <CardsToGetDialog deck={deck} owned={owned} onClose={() => setShopping(false)}
                          onCopied={(copies) => { setNote(`${copies} ${copies === 1 ? 'card' : 'cards'} to get copied.`); announce('Cards to get copied to the clipboard.'); }} />
      )}

      {downloading && (
        <DownloadDialog title="Download this deck" csv={() => downloadDeckCsv(id)} text={() => downloadDeckText(id)} copy={() => copyDeckText(id)}
                        onClose={() => setDownloading(false)}
                        onCopied={() => { setNote('List copied.'); announce('List copied to the clipboard.'); }} />
      )}

      {/* A command zone spot's search window: only cards allowed in the spot */}
      {slotSearch !== null && slotQuery(format, slotSearch, commandCard(deck, 0)) && (
        <SlotSearchDialog
          title={`Choose your ${slotName(format, slotSearch, commandCard(deck, 0)).toLowerCase()}`}
          query={slotQuery(format, slotSearch, commandCard(deck, 0))!}
          hint={slotHint(format, slotSearch, commandCard(deck, 0))}
          onChoose={(print) => chooseForSlot(slotSearch, print)}
          onCancel={() => setSlotSearch(null)}
        />
      )}

      {/* "Add to a binder/list": choose a binder (you own it) or a list (a wishlist) */}
      {addingCard && (
        <AddToCollectionDialog card={addingCard} haveOtherVersion={marks.get(addingCard) === 'printing'} onDone={addedToCollection} onCancel={() => setAddingIndex(null)} />
      )}
    </KeyboardAvoidingView>
  );
}

// The screen's look: the search bar and switch at the top, the cards
// filling the rest
const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, gap: 8, zIndex: 10 },
  // The search bar with the buttons under it (the floating selection bar is laid over this).
  // "zIndex" is which layer it is drawn on: higher than the tabs below, so its drop-downs open OVER them.
  searchArea: { gap: 8, ...TOP_SEARCH_PLACE, zIndex: 20 },
  listArea: { flex: 1 },
  // The Main deck / Sideboard / Maybe tabs (like the Card Finder's): a thin line under the row, and an
  // orange line under the one showing
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, ...TOP_SEARCH_PLACE },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderBottomWidth: 3, marginBottom: -StyleSheet.hairlineWidth },
  tabText: { fontSize: FONT.body, fontWeight: '700' },
  // The power bracket button, and the window's choices
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  identityDots: { alignSelf: 'center', paddingHorizontal: 4 },
  bracketChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: ROUND.medium, paddingVertical: 6, paddingHorizontal: 10 },
  bracketText: { fontSize: FONT.small, fontWeight: '600' },
  bracketList: { gap: 8 },
  // The combo check's line in the Power bracket window
  comboLine: { borderWidth: 1.5, borderRadius: ROUND.medium, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bracketOption: { borderWidth: 1.5, borderRadius: ROUND.medium, paddingVertical: 8, paddingHorizontal: 12, gap: 2 },
  bracketOptionName: { fontSize: FONT.body, fontWeight: '700' },
  dropOutline: { position: 'absolute', top: 4, left: 8, right: 8, bottom: 4, borderWidth: 2, borderStyle: 'dashed', borderRadius: ROUND.medium, zIndex: 25 },
  // The invisible cover: it sits above the cards but below the search bar (which has zIndex 10)
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 5 },
  // The card's window: the copies, then the buttons
  printings: { gap: 10, alignItems: 'center' },
  printingsText: { fontSize: FONT.small, textAlign: 'center' },
  printRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  printChoice: { alignItems: 'center', gap: 4, width: 84 },
  printPicture: { width: 84, height: 117, borderRadius: ROUND.small },
  printLabel: { fontSize: FONT.caption },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  // The "Show" box beside the bracket button: a slimmer drop-down box than the Card Finder's
  ownChip: { alignSelf: 'flex-start' },
  ownBox: { minHeight: 36, borderRadius: ROUND.large },
  missingText: { fontSize: FONT.body, textAlign: 'center' },
});
