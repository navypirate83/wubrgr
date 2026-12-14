/* =====================================================================
   THE CARD FINDER'S PICTURE GRID
   Under the search box, cards start filling in as soon as you type the
   first letter: pictures of every card with a name word that starts with
   what you typed, A to Z. The rows fill the screen from side to side, with
   the same number of cards across as the binders show (one saved setting for
   both; see binderView.ts), the pictures stretching to fit. Scroll down and more load. Tap a
   card to open it in the Card Finder (the screen decides what that does).
   If nothing matches what you typed (a typo, say), the cards for the
   closest names are shown instead.
   The grid stays on the screen (just hidden) while a card is open, so
   going back finds your results and scroll spot just as you left them.
   ===================================================================== */

import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { loadGridPage } from '@/lib/cardGrid';
import { looksLikeSearchSyntax } from '@/lib/cardFilters';
import type { ScryfallCard } from '@/lib/scryfall';
import { nameHasWords, type NameEntry } from '@/lib/nameSearch';
import { CARD_BACK, imageFor } from '@/lib/cards';
import { pictureSource } from '@/lib/http';
import { useColors } from '@/hooks/useTheme';
import { NoCardsFound, SearchError, Searching } from '@/components/search/SearchStates';
import { cardsAcross, onCardsAcrossChange } from '@/lib/binderView';

// The gap between cards, and the room at each side of the grid (points)
const GAP = 8;
const SIDE = 16;
// A real card is 63 mm wide and 88 mm tall
const CARD_RATIO = 63 / 88;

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
  const listRef = useRef<FlatList<ScryfallCard>>(null);
  // How far down the grid was scrolled, so coming back can put it there again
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
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, filters]);

  // Coming back from a card: scroll to where the grid was
  useEffect(() => {
    if (visible) {
      const spot = offset.current;
      requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: spot, animated: false }));
    }
  }, [visible]);

  // How many cards sit side by side: the SAME number the binders use (Settings, the pinch and the zoom
  // buttons in a binder change it too), so the search fills the screen the same way. The cards stretch
  // or shrink so the row always runs from one side of the screen to the other.
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  const columns = Math.max(1, across);
  const room = width - SIDE * 2;
  const cardWidth = Math.max(1, Math.floor((room - GAP * (columns - 1)) / columns));
  const gridWidth = columns * cardWidth + (columns - 1) * GAP;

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

  return (
    <View style={[styles.fill, !visible && styles.hidden]} onLayout={measure}>
      {width > 0 && (
        <FlatList
          ref={listRef}
          // A new number of columns needs a fresh list
          key={columns}
          data={notice ? [] : cards}
          numColumns={columns}
          keyExtractor={(card) => card.id}
          showsVerticalScrollIndicator={false}
          // Taps on a card work while the keyboard is up; dragging puts it away
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={64}
          // Near the end: load the next page
          onEndReachedThreshold={1.5}
          onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage(); }}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          contentContainerStyle={[styles.content, { width: gridWidth }]}
          ListHeaderComponent={notice ?? undefined}
          ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={styles.more} /> : undefined}
          renderItem={({ item }) => <GridCard card={item} width={cardWidth} onPick={onPick} />}
        />
      )}
    </View>
  );
}

// One card in the grid: its picture (the card back if it has none). If the
// picture won't download (the picture website is down, or the connection is
// poor), the card's name is written on the tile instead, so it is still
// recognisable and can still be tapped.
function GridCard({ card, width, onPick }: { card: ScryfallCard; width: number; onPick: (card: ScryfallCard) => void }) {
  const colors = useColors();
  const [failed, setFailed] = useState(false);
  const src = imageFor(card, 0, ['small', 'normal']) ?? CARD_BACK;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={card.name}
      onPress={() => onPick(card)}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.7 : 1 }, styles.card]}
    >
      <Image
        source={pictureSource(src)}
        style={[{ width, height: width / CARD_RATIO }, styles.picture, { backgroundColor: colors.surface }]}
        contentFit="cover"
        transition={120}
        onError={() => setFailed(true)}
      />
      {/* The name, only when the picture failed */}
      {failed && (
        <View style={[styles.nameOnly, { width, height: width / CARD_RATIO }]} pointerEvents="none">
          <Text style={[styles.nameOnlyText, { color: colors.text }]} numberOfLines={4}>{card.name}</Text>
        </View>
      )}
    </Pressable>
  );
}

// The look: the grid is centered, cards have rounded corners like real ones
const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  content: { alignSelf: 'center', paddingTop: 8, paddingBottom: 48 },
  card: { marginBottom: GAP },
  picture: { borderRadius: 6 },
  nameOnly: { position: 'absolute', top: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 8 },
  nameOnlyText: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  notice: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  noticeText: { fontSize: 16, textAlign: 'center' },
  more: { paddingVertical: 16 },
});
