/* =====================================================================
   CARD FINDER (the Search tab): THE MTG CARD FINDER
   Look up any Magic card by name, see its picture and details, and pick
   the exact set, version and language. Two tabs sit at the very top:
   CARDS (everything below: the search box and its cards) and SETS (a list
   of every set; tap one to see all its cards, then tap a card to open it
   here). See SetsTab.tsx. Which tab is showing and which set is open are
   in the page's address ("?tab=sets&show=trc"), so the header's back arrow
   steps back through them like any other page: from a card to its set, from
   a set to the list of sets. Opening the Card Finder from a binder, list or
   deck (its "+") always starts on the Cards tab, because that address has no tab.
   The search box is under the tabs.
   Type even one letter and the area under it fills with pictures of
   matching cards, A to Z (CardGrid). Tap one and its details show in the
   card area (CardPanel), with a "Back to results" button, and what was
   typed stays in the box. Tapping the box just lets you carry on typing;
   changing the text, or pressing Enter, brings the picture grid back.
   A shared link (like /search?set=isd&number=51) opens one exact card.
   The card data comes from Scryfall, through TanStack Query, which
   remembers each answer so nothing is downloaded twice.
   Opened from a binder, the address also says which binder (and maybe
   which pocket) the "+" Add to binder button fills, and a back arrow
   beside the screen's title leads back to that binder. Opened from a
   list ("?list=<id>"), the "+" puts the card into that list instead,
   and the back arrow leads back to the list.
   The card area shows one of four clearly different states: Searching…
   (loading), a red-edged box with "Try again" (error), "No cards found"
   (empty), or the card itself (data). See SearchStates.tsx.
   Keyboard handling: the whole screen is a KeyboardAvoidingView, which
   shrinks the screen to the space above the phone's keyboard, so the
   keyboard never covers the search box or its list of suggestions.
   ===================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type TextInput,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  cardByNamePath, cardBySetPath, loadCard, loadCardNames, loadSetIcons, type ScryfallCard,
} from '@/lib/scryfall';
import { prepareNames } from '@/lib/nameSearch';
import { finishFromParam, plural, type Finish } from '@/lib/cards';
import { binderName, findBinder } from '@/lib/binderStorage';
import { findList } from '@/lib/listStorage';
import { findDeck } from '@/lib/deckStorage';
import { RequestError } from '@/lib/http';
import { useShortcutKeys } from '@/hooks/useShortcutKeys';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { MAX_CONTENT_WIDTH } from '@/theme/colors';
import ShortcutsDialog, { type Shortcut } from '@/components/ShortcutsDialog';
import SearchBox from '@/components/search/SearchBox';
import CardGrid from '@/components/search/CardGrid';
import ActiveFilters from '@/components/search/ActiveFilters';
import FilterSheet, { FilterPanel } from '@/components/search/FilterPanel';
import { cardCount, filterChips, filtersQuery, NO_FILTERS, type Filters } from '@/lib/cardFilters';
import FinderTabs, { type FinderTab } from '@/components/search/FinderTabs';
import { rememberFinderPlace } from '@/lib/finderMemory';
import SetsTab from '@/components/search/SetsTab';
import CardPanel, { cardLayout } from '@/components/search/CardPanel';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { NoCardsFound, SearchError, Searching } from '@/components/search/SearchStates';
import { addressValue, pocketFromAddress } from '@/components/search/AddToBinder';

// One card lookup: the Scryfall address that finds it, which side and
// language a shared link asked for, the name typed (for "Searching…"),
// and a number that's new for every lookup (so searching for the same
// card again starts it fresh).
type Lookup = {
  path: string;
  face: number;
  lang: string | null;
  name?: string;
  number: number;
};

// The keys listed in this screen's Keyboard shortcuts window (press ?;
// computers only)
const searchShortcuts: Shortcut[] = [
  { keys: '/', does: 'Jump to the search box' },
  { keys: 'Esc', does: 'Leave the search box, so these keys work' },
  { keys: '[  ]', does: 'Previous / next version in this set' },
  { keys: '{  }', does: 'Previous / next set (Shift + [ / ])' },
  { keys: 'F', does: 'Flip a two-sided card' },
  { keys: 'A', does: 'Add to binder (when signed in or using the app locally)' },
  { keys: 'S', does: 'Share: copy a link to this card' },
  { keys: 'B', does: 'Back to the binder you came from' },
  { keys: '?', does: 'Show this list' },
];

// The window width (points) from which the filters sit beside the cards instead of in a pop-up
const DOCK_WIDTH = 1000;

// A counter for numbering lookups
let lookupCount = 0;

// The lookup for one exact printing in a shared link's address (null if
// the address doesn't name one)
function lookupFromAddress(set: string | null, number: string | null, face: string | null, lang: string | null): Lookup | null {
  if (!set || !number) return null;
  return { path: cardBySetPath(set, number), face: face === 'back' ? 1 : 0, lang, number: ++lookupCount };
}

// Did a lookup fail because Scryfall has no such card (the "empty"
// state), rather than because something went wrong (the "error" state)?
// Scryfall's "not found" answers can't be fixed by trying again, and
// come with Scryfall's own message (not "Scryfall had a problem...").
function isNotFound(error: unknown): boolean {
  return error instanceof RequestError && !error.offline && !error.retryable
    && !error.message.startsWith('Scryfall had a problem');
}

export default function CardFinderScreen() {
  const colors = useColors();
  // The header's height: the keyboard handling below needs it to work
  // out how much of the screen the keyboard covers
  const headerHeight = useHeaderHeight();

  // The address's "?set=...&number=..." details, from a shared link or
  // from a binder
  const params = useLocalSearchParams();
  const setParam = addressValue(params.set);
  const numberParam = addressValue(params.number);
  const faceParam = addressValue(params.face);
  const langParam = addressValue(params.lang);
  const foilParam = addressValue(params.foil);

  // The card to look up. A shared link sets the first one: one exact
  // printing, maybe its back side ("face=back") or another language
  // ("lang=ja"). Otherwise there's nothing to look up until a search.
  const [lookup, setLookup] = useState<Lookup | null>(
    () => lookupFromAddress(setParam, numberParam, faceParam, langParam),
  );

  // The finish: not foil, foil or etched. It carries on from card to card.
  // A shared link with "foil=1" (or "foil=etched") starts with it on.
  const [finish, setFinish] = useState<Finish>(() => finishFromParam(foilParam));

  // What fills the area under the search box: the picture grid of matching
  // cards ('grid'), or one card's details ('card'). It starts on the card
  // area (the card back, until something is looked up), switches to the grid
  // as soon as anything is typed, and switches to the card when one is picked.
  const [mode, setMode] = useState<'grid' | 'card'>('card');
  // Was the card on show picked from the grid? (Then "Back to results" is shown.)
  const [fromGrid, setFromGrid] = useState(false);
  // The text the grid searches for: what was typed, once typing pauses
  const [gridText, setGridText] = useState('');
  const gridTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // What was last typed (not a card's name put in the box), to bring back
  // when returning to the grid
  const typedText = useRef('');
  // A note from the grid for under the search box (like "showing the closest names")
  const [gridHint, setGridHint] = useState('');

  // The Filters (colors, type, mana value...): what's switched on, whether the pop-up is open (phones
  // and narrow windows), and how many cards the search finds now (told by the grid)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const filterQuery = useMemo(() => filtersQuery(filters), [filters]);
  const filterCount = useMemo(() => filterChips(filters).length, [filters]);
  // A wide window has room for the filters beside the cards; a narrow one opens them as a pop-up
  const { width: windowWidth } = useWindowDimensions();
  const docked = windowWidth >= DOCK_WIDTH;
  // Changing a filter shows the picture grid (not an open card) with the new results
  function changeFilters(next: Filters) {
    setFilters(next);
    setMode('grid');
  }

  // Which tab is showing (the card search or the list of sets) and which set's cards are open in
  // the Sets tab: both come from the page's address, so the back arrow steps through them. No
  // "tab" in the address means the Cards tab. The card search stays drawn (hidden) while the Sets
  // tab shows, so it's as you left it.
  const tab: FinderTab = addressValue(params.tab) === 'sets' ? 'sets' : 'cards';
  const showParam = addressValue(params.show) ?? null;
  // Remember where you are, so the magnifying glass tab brings you back here (see lib/finderMemory.ts)
  useEffect(() => { rememberFinderPlace(tab, showParam); }, [tab, showParam]);
  // Go to a tab: a new step for the back arrow
  // (Tapping Sets while already looking inside a set goes to the list of sets.)
  const goTab = (next: FinderTab) => {
    if (next === 'sets' && tab === 'sets') {
      if (showParam) router.setParams({ tab: 'sets', show: undefined });
      return;
    }
    router.setParams({ tab: next === 'sets' ? 'sets' : undefined });
  };

  // A message from adding to a binder (like "That binder is full."),
  // shown under the search box instead of the usual one until the next
  // card is looked up
  const [addMessage, setAddMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // This screen is a tab, so it stays open when another screen sends it
  // a new card (a binder's "look this card up"). When the address names
  // a different printing from last time, look that one up. (This is done
  // right here while drawing: React allows it, and redraws straight away.)
  const addressKey = setParam && numberParam ? [setParam, numberParam, faceParam, langParam].join('|') : null;
  const [seenAddress, setSeenAddress] = useState(addressKey);
  if (addressKey !== seenAddress) {
    setSeenAddress(addressKey);
    const next = lookupFromAddress(setParam, numberParam, faceParam, langParam);
    if (next) {
      setLookup(next);
      setFinish(finishFromParam(foilParam));
      setAddMessage(null);
      // A card sent from elsewhere shows the card itself, not the picture grid
      setMode('card');
      setFromGrid(false);
    }
  }

  // Is someone using the binders? And was this screen opened from a
  // binder ("?binder=<id>", maybe with the pocket to fill)? (A binder
  // that no longer exists is ignored.)
  const { usingBinders } = useAccount();
  const binderParam = addressValue(params.binder);
  const fromBinder = binderParam && findBinder(binderParam) ? binderParam : null;
  const pocket = pocketFromAddress(params);
  // Or was it opened from a list ("?list=<id>")? (A list that no longer
  // exists is ignored.)
  const listParam = addressValue(params.list);
  const fromList = listParam && findList(listParam) ? listParam : null;
  // Or from a card in a deck ("?deck=<id>&at=<spot>")? Then the "+" changes
  // that card to the one shown. (A deck that no longer exists is ignored.)
  const deckParam = addressValue(params.deck);
  const deckSpot = parseInt(addressValue(params.at) ?? '', 10);
  const toDeck = deckParam && findDeck(deckParam) && deckSpot >= 0 ? { id: deckParam, at: deckSpot } : null;

  // What's typed in the search box, and a handle on the box
  const [text, setText] = useState('');
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  // The scrolling card area (scrolled back to the top for each new card)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // The Keyboard shortcuts window, and reading messages out to screen readers
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // How tall the card area is, and how wide the page: a big enough window
  // keeps the card in place and scrolls only the details beside it
  const [viewHeight, setViewHeight] = useState(0);
  const contentWidth = useContentWidth();
  const { announce } = useAnnouncer();

  /* ----- Downloads (TanStack Query runs these and remembers them) ----- */

  // Every card name, downloaded once and prepared for the fuzzy search.
  // ("select" prepares it; it's only redone if the names change.)
  const names = useQuery({ queryKey: ['card-names'], queryFn: loadCardNames, select: prepareNames });

  // Every set's symbol picture, for the Set picker
  const setIcons = useQuery({ queryKey: ['set-icons'], queryFn: loadSetIcons });

  // The card being looked up, and all its printings. While a new one
  // loads, the old card stays on show ("keepPreviousData"), dimmed with
  // a spinner, instead of the screen going blank.
  const cardQuery = useQuery({
    queryKey: ['card', lookup?.path],
    queryFn: () => loadCard(lookup!.path),
    enabled: lookup !== null,
    placeholderData: keepPreviousData,
  });

  // The lookup whose card is on show: the current one once its answer
  // has arrived, the one before while it's still loading, and none
  // after a lookup fails. (Updated right here while drawing, so the new
  // card and its lookup always show together.)
  const [shownLookup, setShownLookup] = useState<Lookup | null>(null);
  const arrived = cardQuery.isSuccess && !cardQuery.isPlaceholderData;
  if (arrived && shownLookup !== lookup) setShownLookup(lookup);
  const result = cardQuery.isError ? undefined : cardQuery.data;

  // When a card arrives that did NOT come from the picture grid (a link, a
  // binder), put its full name in the search box. A card picked from the grid
  // leaves the box alone, so the search you were typing is still there to
  // carry on from. (Nor if the person has gone back to typing meanwhile.)
  const cardName = arrived ? cardQuery.data?.card.name : undefined;
  const modeNow = useRef(mode);
  modeNow.current = mode;
  const fromGridNow = useRef(fromGrid);
  fromGridNow.current = fromGrid;
  useEffect(() => {
    if (cardName && modeNow.current === 'card' && !fromGridNow.current) setText(cardName);
  }, [cardName, lookup?.number]);

  // Stop a waiting grid search if the screen goes away
  useEffect(() => () => clearTimeout(gridTimer.current), []);

  // Each new card starts with the screen scrolled to the top
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [shownLookup?.number]);

  // Look up a card by name. "exact" is true when the name is a real card's
  // name (from the picture grid); otherwise Scryfall guesses the closest match.
  function searchFor(name: string, exact: boolean) {
    setAddMessage(null);
    setLookup({ path: cardByNamePath(name, exact), face: 0, lang: null, name, number: ++lookupCount });
    setMode('card');
  }

  // Anything typed in the search box (or cleared with the "×"): show the
  // picture grid and search from the first letter. The grid's search waits
  // for a short pause in typing, so it doesn't search on every key.
  function handleTyped(value: string) {
    setText(value);
    typedText.current = value;
    setMode('grid');
    clearTimeout(gridTimer.current);
    gridTimer.current = setTimeout(() => setGridText(value), value.trim() ? 60 : 0);
  }

  // A card in the grid was tapped: open it (and put the phone's keyboard away)
  function pickCard(card: ScryfallCard) {
    if (Platform.OS !== 'web') Keyboard.dismiss();
    setFromGrid(true);
    searchFor(card.name, true);
  }

  // A card in a set's list (the Sets tab) was tapped: open that exact printing on the Cards tab. The
  // address changes (the set stays in it), so the back arrow comes back to the set's cards.
  function openFromSet(card: ScryfallCard) {
    if (Platform.OS !== 'web') Keyboard.dismiss();
    router.setParams({ tab: undefined, set: card.set, number: card.collector_number, face: undefined, lang: undefined, foil: undefined });
  }

  // A set was opened in the Sets tab (or closed: null): a new step for the back arrow
  function showSet(code: string | null) {
    router.setParams({ tab: 'sets', show: code ?? undefined });
  }

  // The Search key (Enter): go to the picture grid for what's in the box,
  // straight away, and put the phone's keyboard away
  function submitSearch(value: string) {
    clearTimeout(gridTimer.current);
    setGridText(value);
    typedText.current = value;
    setMode('grid');
    if (Platform.OS !== 'web') Keyboard.dismiss();
  }

  // "Back to results": the grid again, with the text that was typed
  function backToGrid() {
    setText(typedText.current);
    setMode('grid');
  }

  /* ----- Which of the four states the card area is in ----- */

  // error or empty: the lookup failed (and isn't being tried again by
  // itself); "notFound" tells the two apart
  const failed = cardQuery.isError;
  const notFound = failed && isNotFound(cardQuery.error);
  // loading, with no card to keep showing in the meantime
  const firstLoad = !failed && cardQuery.isFetching && !(result && shownLookup);

  /* ----- The message under the search box ----- */

  const { hint, hintIsError } = useMemo(() => {
    // The picture grid has its own note (or none)
    // (With filters on, it also says how many cards the search found)
    if (mode === 'grid') {
      const count = filterQuery && total !== null ? cardCount(total) : '';
      return { hint: gridHint || count, hintIsError: false };
    }
    if (cardQuery.isFetching) return { hint: 'Loading…', hintIsError: false };
    if (cardQuery.isError) return { hint: notFound ? 'No cards found.' : 'Couldn\'t load that card.', hintIsError: true };
    if (cardQuery.data) {
      const setCount = new Set(cardQuery.data.prints.map((p) => p.set)).size;
      return {
        hint: `${plural(cardQuery.data.prints.length, 'printing')} across ${plural(setCount, 'set')}.`,
        hintIsError: false,
      };
    }
    // Nothing looked up yet: nothing to say
    return { hint: '', hintIsError: false };
  }, [mode, gridHint, filterQuery, total, cardQuery.isFetching, cardQuery.isError, notFound, cardQuery.data]);

  /* ----- Going back to the binder this screen was opened from ----- */

  // Where "back" goes when this screen was opened from a list or a
  // binder (that list or binder), and what screen readers call it; null
  // when it was opened on its own
  const back = toDeck
    ? { to: `/binders/deck/${encodeURIComponent(toDeck.id)}`, name: findDeck(toDeck.id)?.name ?? 'the deck' }
    : fromList
    ? { to: `/binders/list/${encodeURIComponent(fromList)}`, name: findList(fromList)?.name ?? 'the list' }
    : usingBinders && fromBinder
      ? { to: `/binders/${encodeURIComponent(fromBinder)}`, name: binderName(fromBinder) }
      : null;
  const backTo = back?.to ?? null;

  // The back arrow at the top left is the same as on every other page (see
  // AppHeader.tsx): it goes to the page you were just on, which is the list
  // or binder this screen was opened from. The B key on a computer (in
  // CardPanel) goes straight to that list or binder.

  // Android's own Back (the swipe in from the screen's edge, or the Back
  // button) does EXACTLY what the arrow does: the app's own handler (see
  // app/_layout.tsx) takes you to the page you were just on. The only thing
  // handled here is a card picked from the picture grid, which goes back to
  // the grid first. "useFocusEffect" listens only while this screen is in
  // view; returning true says "handled".
  const backToResults = mode === 'card' && tab === 'cards' && fromGrid;
  useFocusEffect(useCallback(() => {
    if (!backToResults) return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      backToGrid();
      return true;
    });
    return () => listener.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backToResults]));

  /* ----- Shortcut keys that work even before a card is shown (computers) ----- */

  //  /  jump to the search box (its text is selected, so typing replaces it)
  //  ?  the Keyboard shortcuts window
  useShortcutKeys((event) => {
    if (tab !== 'cards') return;   // the keys are for the card search
    if (event.key === '/') {
      event.preventDefault();   // "/" would otherwise start the browser's quick find
      searchRef.current?.focus();
    } else if (event.key === '?') {
      event.preventDefault();
      setShortcutsOpen(true);
    }
  });

  // The card area as a whole doesn't scroll then (a message or spinner still can)
  const fitted = !failed && !firstLoad && cardLayout(contentWidth, viewHeight).fitted;

  return (
    // The whole screen shrinks to the space above the keyboard while
    // it's up ("padding" adds room at the bottom the size of the part
    // the keyboard covers). Browsers handle this by themselves.
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={headerHeight}
    >
      {/* THE CARDS TAB (hidden, not removed, while the Sets tab shows). On a wide window the
          filters sit in a column on the left, with the search and the cards beside them. */}
      <View style={[styles.fill, tab !== 'cards' && styles.hidden, docked && styles.dockedRow]}>
      {docked && (
        <View style={[styles.dock, { borderRightColor: colors.border }]}>
          <FilterPanel filters={filters} onChange={changeFilters} />
        </View>
      )}
      <View style={styles.fill}>
      <SearchBox
        // The Cards / Sets tabs, drawn just under the box
        tabs={<FinderTabs tab={tab} onChange={goTab} />}
        onFilters={docked ? undefined : () => { Keyboard.dismiss(); setFiltersOpen(true); }}
        filterCount={filterCount}
        value={text}
        onChange={handleTyped}
        onSubmit={submitSearch}
        // Tapping the box selects its text only when it holds a card's name
        // (so typing replaces it), not when it holds the search you typed
        selectOnFocus={mode === 'card' && !fromGrid}
        onLeave={() => announce('Left the search box. The shortcut keys work now: press ? to see them.')}
        hint={addMessage ? addMessage.text : hint}
        hintIsError={addMessage ? addMessage.isError : hintIsError}
        onShowShortcuts={() => setShortcutsOpen(true)}
        inputRef={searchRef}
      >
        {/* One chip for each filter that's on (with an X to switch it off) */}
        <ActiveFilters filters={filters} onChange={changeFilters} />

        {/* The picture grid of matching cards: always there (just hidden
            while a card is open), so going back finds it as it was */}
        <CardGrid
          text={gridText}
          names={names.data}
          onPick={pickCard}
          visible={mode === 'grid'}
          onHint={setGridHint}
          filters={filterQuery}
          onTotal={setTotal}
        />

        {/* "Back to results": only for a card picked from the grid */}
        {mode === 'card' && fromGrid && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to the search results"
            onPress={backToGrid}
            style={({ pressed }) => [styles.backRow, pressed && { backgroundColor: colors.surfaceHover }]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.accent} />
            <Text style={[styles.backText, { color: colors.accent }]} >Back to results</Text>
          </Pressable>
        )}

        {/* The card area, which scrolls (left out while the grid shows, so
            its shortcut keys don't act on a hidden card). "handled" lets
            taps on buttons work while the keyboard is up; dragging the
            card area puts the keyboard away. */}
        {mode === 'card' && (
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          style={styles.fill}
          contentContainerStyle={[styles.content, fitted && styles.contentFitted]}
          onLayout={(e) => setViewHeight(Math.round(e.nativeEvent.layout.height))}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {failed ? (
            // ERROR or EMPTY: say what happened, instead of a card
            notFound ? (
              <NoCardsFound message={(cardQuery.error as Error).message} />
            ) : (
              <SearchError
                message={(cardQuery.error as Error).message || 'Something went wrong.'}
                onRetry={() => cardQuery.refetch()}
                retrying={cardQuery.isFetching}
              />
            )
          ) : firstLoad ? (
            // LOADING, with no card to show yet
            <Searching name={lookup?.name} />
          ) : (
            // DATA (or, before any search, the back of a card). "key"
            // makes React draw a fresh card area for each card looked
            // up, so it starts on the printing Scryfall found.
            <CardPanel
              key={result && shownLookup ? shownLookup.number : 'empty'}
              result={result && shownLookup ? result : undefined}
              startFace={shownLookup?.face ?? 0}
              startLang={shownLookup?.lang ?? null}
              setIcons={setIcons.data}
              finish={finish}
              setFinish={setFinish}
              busy={cardQuery.isFetching}
              announce={announce}
              usingBinders={usingBinders}
              fromBinder={fromBinder}
              pocket={pocket}
              toList={fromList}
              toDeck={toDeck}
              viewHeight={viewHeight}
              onMessage={(message, isError = false) => setAddMessage(message === null ? null : { text: message, isError })}
            />
          )}
        </ScrollView>
        )}
      </SearchBox>
      </View>
      </View>

      {/* The filters pop-up (phones and narrow windows) */}
      {!docked && (
        <FilterSheet open={filtersOpen} filters={filters} onChange={changeFilters} onClose={() => setFiltersOpen(false)}
                     total={total} busy={false} />
      )}

      {/* THE SETS TAB */}
      <SetsTab tabs={<FinderTabs tab={tab} onChange={goTab} />} visible={tab === 'sets'} shownCode={showParam} onShow={showSet} onPickCard={openFromSet}
               usingBinders={usingBinders} announce={announce} />

      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        intro="These work anywhere on the screen, except while you're typing in a box."
        shortcuts={searchShortcuts}
      />
    </KeyboardAvoidingView>
  );
}

// The screen's look: the card area is centered, never wider than the
// app's widest content, with 16 points of room at each side and extra
// room at the bottom so the last box isn't against the tab bar
const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  // Out of sight but still there, so it keeps what it shows
  hidden: { display: 'none' },
  // A wide window: the filters in a column at the left, the cards beside them
  dockedRow: { flexDirection: 'row' },
  dock: { width: 340, borderRightWidth: StyleSheet.hairlineWidth },
  content: {
    width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center',
    paddingHorizontal: 16, paddingTop: 4, paddingBottom: 48,
  },
  // Exactly the window's height, so the two columns inside do the scrolling
  contentFitted: { flex: 1, paddingBottom: 0 },
  // The "Back to results" button above a card picked from the grid
  backRow: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2,
    minHeight: 44, paddingLeft: 12, paddingRight: 16, marginLeft: 8, borderRadius: 8,
  },
  backText: { fontSize: 16, fontWeight: '600' },
});
