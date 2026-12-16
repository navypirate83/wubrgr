/* =====================================================================
   THE CARD FINDER'S RESULTS (A PICTURE GRID OR A LIST)
   A row of buttons at the top, the same as on a set's page: List and Grid, and on the website the
   zoom (− and +) for the grid, which also zooms by pinching. The choice is remembered on this device
   (see searchResultsView in lib/setView.ts). There's no Sort button: the results come in the order
   the search gives them (A to Z, or the closest names).
   Under the search box, cards start filling in as soon as you type the
   first letter: pictures of every card with a name word that starts with
   what you typed, A to Z. The cards are drawn by the SAME list the binders use
   (components/binder/CardList.tsx), so they look and zoom exactly alike. The rows fill the screen from side to side, with
   the same number of cards across as the binders show (one saved setting for
   both; see binderView.ts), the pictures stretching to fit. Scroll down and more load. Tap a
   card to open it in the Card Finder (the screen decides what that does).
   If nothing matches what you typed (a typo, say), the cards for the
   closest names are shown instead.
   The grid stays on the screen (just hidden) while a card is open, so
   going back finds your results and scroll spot just as you left them.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { loadGridPage } from '@/lib/cardGrid';
import { looksLikeSearchSyntax } from '@/lib/cardFilters';
import type { ScryfallCard } from '@/lib/scryfall';
import { nameHasWords, type NameEntry } from '@/lib/nameSearch';
import { useColors } from '@/hooks/useTheme';
import { NoCardsFound, SearchError, Searching } from '@/components/search/SearchStates';
import { cardsAcross, onCardsAcrossChange } from '@/lib/binderView';
import { chooseSearchView, onSetViewChange, searchResultsView } from '@/lib/setView';
import ViewSwitch from '@/components/binder/ViewSwitch';
import { SPACE } from '@/theme/colors';
import { pickedPrice } from '@/lib/prices';
import { useSettings } from '@/hooks/useSettings';
import type { BinderPrices } from '@/hooks/useBinderPrices';
import CardList, { type CardEntry } from '@/components/binder/CardList';
import { asBinderCard } from '@/components/search/SetCardsPage';

type Props = {
  // What to search for (already settled: the screen waits for typing to pause)
  text: string;
  // The full list of card names, for the closest-names fallback
  names: NameEntry[] | undefined;
  // A card was tapped
  onPick: (card: ScryfallCard) => void;
  // False while a card is open (the grid is hidden but kept)
  visible: boolean;
  // Tells the screen a message for under the search box ("" for none)
  onHint: (message: string) => void;
  // The Filters panel's choices as a Scryfall search ("" when no filter is on)
  filters: string;
  // Tells the screen how many cards the whole search found (null: no search, or still loading)
  onTotal: (total: number | null) => void;
};

export default function CardGrid({ text, names, onPick, visible, onHint, filters, onTotal }: Props) {
  const colors = useColors();
  // A search runs when something is typed or a filter is on
  const searching = text.trim() !== '' || filters !== '';
  // Typed Scryfall search words ("t:elf") can't be narrowed by name while waiting
  const nameOnly = filters === '' && !looksLikeSearchSyntax(text.trim());
  // How wide the area is, so we know how many cards fit across
  const [width, setWidth] = useState(0);
  // The list's scroll functions (it fills this in), and how far down it was scrolled when it was last seen,
  // so coming back from a card can put it there again
  const scroll = useRef<{ offset: () => number; scrollTo: (offset: number) => void } | null>(null);
  const offset = useRef(0);

  // The pages of cards for what's typed. Each page of 175 is one Scryfall
  // search; scrolling to the end asks for the next. Answers are remembered.
  const query = useInfiniteQuery({
    queryKey: ['card-grid', text.trim().toLowerCase(), filters],
    queryFn: ({ pageParam }) => loadGridPage(text, pageParam, names, filters),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.hasMore ? all.length + 1 : undefined),
    enabled: searching,
    staleTime: 5 * 60 * 1000,
    // While the next search loads, keep the cards from the last one on
    // screen (so the grid never goes blank between letters)
    placeholderData: keepPreviousData,
  });
  // Those old cards are narrowed on the spot to fit the new text (typing
  // "aang a" after "aang" keeps just the cards that fit), so the grid
  // follows every key press, before Scryfall has even answered.
  const old = query.isPlaceholderData;
  const loaded = query.data?.pages.flatMap((page) => page.cards) ?? [];
  // (A reskinned card, like Conqueror's Flail printed as "Ronin's Arsenal", fits on either name.)
  const cards = old && nameOnly
    ? loaded.filter((card) => nameHasWords(card.name, text) || (card.flavor_name ? nameHasWords(card.flavor_name, text) : false))
    : loaded;
  const closest = !old && (query.data?.pages[0]?.closest ?? false);

  // Say "closest names" under the search box when these aren't exact matches
  useEffect(() => {
    onHint(searching && closest ? 'No exact match. Showing the closest names.' : '');
  }, [searching, closest, onHint]);

  // Tell the screen how many cards the whole search found (for the Filters panel's button)
  const total = searching && !old && query.data ? query.data.pages[0]?.total ?? null : null;
  useEffect(() => { onTotal(total); }, [total, onTotal]);

  // A brand new search starts back at the top. (Narrowing what's already on
  // screen doesn't: the cards that don't fit just drop out where they are.)
  useEffect(() => {
    if (query.isPlaceholderData) return;
    offset.current = 0;
    scroll.current?.scrollTo(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, filters]);

  // Going to a card remembers how far down the grid was scrolled; coming back scrolls to that spot again
  useEffect(() => {
    if (!visible) {
      offset.current = scroll.current?.offset() ?? offset.current;
      return;
    }
    // The list isn't laid out again on the very first moment, so the scroll is tried a few times
    const spot = offset.current;
    const timers = [0, 80, 300].map((wait) => setTimeout(() => scroll.current?.scrollTo(spot), wait));
    return () => timers.forEach(clearTimeout);
  }, [visible]);

  function measure(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  // What to show instead of cards: nothing typed, loading, an error, or no match
  let notice: ReactElement | null = null;
  if (!searching) {
    notice = (
      <View style={styles.notice}>
        <Ionicons name="search" size={36} color={colors.muted} />
        <Text style={[styles.noticeText, { color: colors.muted }]}>Type a card's name, or use Filters, and the cards appear here.</Text>
      </View>
    );
  } else if (query.isError) {
    notice = <SearchError title="Couldn't search for cards" message={(query.error as Error).message || 'Something went wrong.'} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  } else if (query.isPending) {
    notice = <Searching />;
  } else if (cards.length === 0 && old) {
    // Nothing on screen fits yet and the real answer is still loading: just
    // an empty grid (no spinner or message flashing up between letters)
    notice = null;
  } else if (cards.length === 0) {
    notice = <NoCardsFound message={filters || !nameOnly ? 'No cards match this search and these filters.' : `No card names match “${text.trim()}”.`} />;
  }

  // The cards as a binder's list wants them: one entry each, keyed by the card's own id. (Tapping a tile
  // gives back that key, which is looked up here to find the card.)
  const entries = useMemo<CardEntry[]>(() => cards.map((card) => ({ key: card.id, card: asBinderCard(card) })), [cards]);
  const byKey = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  // No prices are looked up here: a search can span a hundred sets, and each set's price file would have to
  // be downloaded. So the line under each picture shows the set and number only.
  const settings = useSettings();
  const { currency, slot } = pickedPrice(settings);
  const prices = useMemo<BinderPrices>(() => ({
    byKey: new Map(), eachByKey: new Map(), total: null, currency, slot, book: undefined,
    loading: false, failed: false, printings: undefined, fresh: undefined,
  }), [currency, slot]);
  // The number across is the binders' own setting, and the list stretches the pictures to fill the
  // screen from side to side, zooms by pinching, and draws each tile exactly as a binder does
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  // List or grid (remembered on this device)
  const view = useSyncExternalStore(onSetViewChange, searchResultsView, searchResultsView);

  return (
    <View style={[styles.fill, !visible && styles.hidden]} onLayout={measure}>
      {/* The same List / Grid buttons and zoom as a set's page (no Sort: the search decides the order) */}
      {searching && (
        <View style={styles.tools}>
          <ViewSwitch mode={view} modes={['list', 'grid']} onView={chooseSearchView} />
        </View>
      )}
      {width > 0 && (
        <CardList
          entries={notice ? [] : entries}
          mode={view}
          width={width}
          onPick={(key) => { const card = byKey.get(key); if (card) onPick(card); }}
          onCopies={() => { /* these cards aren't yours: no copies */ }}
          noCopies
          across={across}
          prices={prices}
          hideSummary
          scrollApi={scroll}
          // Near the end: load the next page, with a small spinner under the cards while it comes
          onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage(); }}
          footer={query.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={styles.more} /> : undefined}
          empty={notice ?? <View />}
        />
      )}
    </View>
  );
}

// The look: the notices (nothing typed yet, an error, no match) and the spinner under the last card
const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  notice: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  noticeText: { fontSize: FONT.body, textAlign: 'center' },
  more: { paddingVertical: 16 },
  tools: { paddingHorizontal: SPACE.l, paddingTop: 6, paddingBottom: 8 },
});
