/* =====================================================================
   SOMEONE ELSE'S SHARED BINDER, LIST OR DECK (/share/<token>)
   The page a QR code opens. No account is needed and nothing can be
   changed: look, search, sort, switch between List and Grid, pick which
   store's prices to see, turn the group header bars on or off, and tap a card
   to see its condition and today's price. A deck shows its command zone on top,
   then the cards in groups that follow the sort, with the sideboard on a
   tab of its own. The cards come from the server each time the page is
   opened, so it is always how the owner has it now.
   It stands on its own (no tabs or side menu), with the app's name on top.
   ===================================================================== */

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import AppTitle from '@/components/AppTitle';
import Button from '@/components/Button';
import PopupWindow from '@/components/PopupWindow';
import SearchField, { TOP_SEARCH_PLACE } from '@/components/SearchField';
import SymbolText from '@/components/SymbolText';
import CardList, { type CardEntry } from '@/components/binder/CardList';
import ViewSwitch from '@/components/binder/ViewSwitch';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { HeadersSwitch, StoreDropBox } from '@/components/share/SharedControls';
import { useSettings } from '@/hooks/useSettings';
import { PriceStoreChoice, useShownSettings } from '@/hooks/useShownSettings';
import { useColors } from '@/hooks/useTheme';
import { ApiError, apiRequest } from '@/lib/api';
import { BINDER_SORTS, canReverse, headerFor, sortEntries, type BinderSort, type SortHeader } from '@/lib/binderSort';
import { cardCount, type BinderCard } from '@/lib/binderStorage';
import { cardsAcross, onCardsAcrossChange, sortHeadersOn } from '@/lib/binderView';
import { conditionLabel, conditionOf } from '@/lib/cardEdit';
import { finishOf } from '@/lib/cardDetails';
import { languageName } from '@/lib/cards';
import { pictureSource } from '@/lib/http';
import { isSearching, makeNameFilter } from '@/lib/nameFilter';
import { deckFormat } from '@/lib/deckFormats';
import { partOf, sharedDeckHeader, withType } from '@/lib/sharedDeck';
import { PRICE_STORES, formatPrice, pickedPrice, type PriceStore } from '@/lib/prices';

// What the server gives for a link (see server/db/shares.js)
type SharedCard = BinderCard & { typeLine?: string; zone?: 'side' | 'command' | 'maybe' };
type Shared = { kind: 'binder' | 'list' | 'deck'; name: string; username: string; format?: string; cards: SharedCard[] };

// A visitor has no "date added" and no price paid, so those two ways of sorting are left out
const SORTS = BINDER_SORTS.filter((sort) => sort.value !== 'added' && sort.value !== 'change');


export default function SharedScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { token = '' } = useLocalSearchParams<{ token: string }>();

  // Ask for it (every time the page is opened, so it is never an old copy)
  const found = useQuery({
    queryKey: ['shared', token],
    queryFn: () => apiRequest<Shared>(`/shared/${encodeURIComponent(token)}`, { auth: false }),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const shared = found.data;
  const gone = found.error instanceof ApiError && found.error.status === 404;

  // This visit's own view and sort (the visitor's saved ones are left alone)
  const [mode, setMode] = useState<'list' | 'grid'>('grid');
  const [sort, setSort] = useState<BinderSort>('name');
  const [reversed, setReversed] = useState(false);
  const [filter, setFilter] = useState('');
  // A deck with a sideboard has two tabs: this is the one showing
  const [board, setBoard] = useState<'main' | 'side'>('main');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  // The store whose prices this visit shows (null until one is picked: the visitor's own setting)
  const [storeChoice, setStoreChoice] = useState<PriceStore | null>(null);
  const ownStore = useSettings().priceStore;
  const shownStore = storeChoice ?? ownStore;
  // The bars between groups, on or off for this visit (starting the way the visitor has them elsewhere)
  const [headersOn, setHeadersOn] = useState(sortHeadersOn);

  // Picking the sort already in use turns it round, as everywhere else
  function chooseSort(next: BinderSort) {
    if (next === sort) { if (canReverse(next)) setReversed(!reversed); return; }
    setSort(next);
    setReversed(false);
  }

  // Every card with a key, then those matching the search, then sorted (a deck: part by part)
  const allEntries = useMemo<CardEntry[]>(
    () => (shared?.cards ?? []).filter((card) => card.zone !== 'maybe').map((card, index) => ({ key: String(index), card: withType(card) })),
    [shared],
  );
  const searching = isSearching(filter);
  const nameFilter = useMemo(() => makeNameFilter(allEntries, (entry) => entry.card.name), [allEntries]);
  const matching = useMemo(() => {
    if (!searching) return allEntries;
    const byName = new Set(nameFilter(filter).map((entry) => entry.key));
    const typed = filter.trim().toLowerCase();
    return allEntries.filter((entry) => byName.has(entry.key) || ((entry.card as SharedCard).typeLine ?? '').toLowerCase().includes(typed));
  }, [searching, nameFilter, filter, allEntries]);
  const prices = useBinderPrices(allEntries, storeChoice);
  const isDeck = shared?.kind === 'deck';
  const hasSide = isDeck && allEntries.some((entry) => partOf(entry.card) === 'side');
  const hasCommand = isDeck && allEntries.some((entry) => partOf(entry.card) === 'command');
  // Is a card on the tab that is showing? (the command zone is on the Main deck tab; binders and lists have no tabs)
  const onBoard = useCallback(
    (entry: CardEntry) => !isDeck || (partOf(entry.card) === 'side') === (hasSide && board === 'side'),
    [isDeck, hasSide, board],
  );
  // How many cards (counting copies) a tab holds
  const countOn = (side: boolean) => allEntries.filter((entry) => (partOf(entry.card) === 'side') === side).reduce((sum, entry) => sum + cardCount(entry.card), 0);
  const entries = useMemo<CardEntry[]>(() => {
    const sorted = (cards: CardEntry[]) => sortEntries(cards, sort, reversed, { printings: prices.printings, prices: prices.eachByKey, currency: prices.currency, slot: prices.slot });
    const shownCards = matching.filter(onBoard);
    if (!isDeck) return sorted(shownCards);
    // The command zone first, whatever the sort, then everything else in the sort's order
    return [...sorted(shownCards.filter((entry) => partOf(entry.card) === 'command')), ...sorted(shownCards.filter((entry) => partOf(entry.card) !== 'command'))];
  }, [matching, onBoard, isDeck, sort, reversed, prices.printings, prices.eachByKey, prices.currency, prices.slot]);

  // The bars between groups (a deck's are worked out in lib/sharedDeck.ts)
  const commandTitle = deckFormat(shared?.format).command?.kind === 'oathbreaker' ? 'Command zone' : 'Commander';
  const headerOf = useCallback((entry: CardEntry): SortHeader | null => {
    if (!isDeck) return headersOn ? headerFor(entry, sort, { printings: prices.printings }) : null;
    return sharedDeckHeader(entry, { sort, headersOn, hasCommand, commandTitle, context: { printings: prices.printings } });
  }, [isDeck, headersOn, sort, hasCommand, commandTitle, prices.printings]);

  // The tapped card, for its window
  const open = openKey !== null ? allEntries.find((entry) => entry.key === openKey) : undefined;

  return (
    // Everything inside shows the picked store's prices and logo
    <PriceStoreChoice.Provider value={storeChoice}>
    <View style={[styles.page, { backgroundColor: colors.bg }]}>
      {/* The top bar: the app's name (tap it to visit the app) */}
      <View style={[styles.bar, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: insets.top + 12 }]}>
        <Pressable accessibilityRole="link" accessibilityLabel="Go to WUBRG'r" onPress={() => router.replace('/')}>
          <AppTitle />
        </Pressable>
      </View>

      {!shared ? (
        // Still loading, no longer shared, or something went wrong
        <View style={styles.middle}>
          {found.isFetching ? (
            <>
              <ActivityIndicator color={colors.accent} size="large" />
              <Text style={[styles.message, { color: colors.muted }]}>Loading… the first visit can take up to a minute.</Text>
            </>
          ) : gone ? (
            <>
              <Text style={[styles.heading, { color: colors.text }]}>This link isn't shared any more</Text>
              <Text style={[styles.message, { color: colors.muted }]}>Ask the owner for a new QR code.</Text>
            </>
          ) : (
            <>
              <Text style={[styles.heading, { color: colors.text }]}>Couldn't load this</Text>
              <Text style={[styles.message, { color: colors.muted }]}>{(found.error as Error | null)?.message}</Text>
              <Button label="Try again" onPress={() => void found.refetch()} />
            </>
          )}
        </View>
      ) : (
        <>
          {/* The name and whose it is, the search box, and the view and sort buttons */}
          <View style={styles.top}>
            <View style={styles.topColumn}>
              <View>
                <SymbolText style={[styles.name, { color: colors.text }]} accessibilityRole="header">{shared.name}</SymbolText>
                {/* Whose it is on the left, the Headers switch on the right (up here it has room on a narrow phone) */}
                <View style={styles.byRow}>
                  {shared.username ? (
                    <Text style={[styles.by, { color: colors.muted }]}>Shared by <Text style={{ color: colors.text, fontWeight: '700' }}>{shared.username}</Text></Text>
                  ) : <View />}
                  <HeadersSwitch on={headersOn} onChange={setHeadersOn} />
                </View>
              </View>
              <SearchField accessibilityLabel={`Search this ${shared.kind}`} placeholder={`Search this ${shared.kind}…`}
                           value={filter} onChangeText={setFilter} returnKeyType="search" autoCorrect={false} autoCapitalize="none" />
              <ViewSwitch mode={mode} sort={sort} reversed={reversed} onSort={chooseSort} sorts={SORTS} modes={['list', 'grid']}
                          onView={(next) => { if (next === 'list' || next === 'grid') setMode(next); }}
                          beforeSort={<StoreDropBox store={shownStore} onPick={setStoreChoice} />} />

              {/* Main deck and Sideboard tabs, only for a deck that has sideboard cards */}
              {hasSide && (
                <View style={[styles.tabs, { borderBottomColor: colors.border }]} accessibilityRole="tablist">
                  {(['main', 'side'] as const).map((which) => {
                    const chosen = board === which;
                    return (
                      <Pressable key={which} accessibilityRole="tab" accessibilityState={{ selected: chosen }} onPress={() => setBoard(which)}
                                 style={({ pressed }) => [styles.tab, { borderBottomColor: chosen ? colors.accent : 'transparent' }, pressed && { opacity: 0.6 }]}>
                        <Text style={[styles.tabText, { color: chosen ? colors.text : colors.muted }]}>
                          {which === 'main' ? 'Main deck' : 'Sideboard'} {countOn(which === 'side')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>

          {/* The cards, with how many copies of each and no way to change them */}
          <CardList
            entries={entries}
            mode={mode}
            width={width}
            across={across}
            prices={prices}
            headerOf={headerOf}
            onPick={setOpenKey}
            onCopies={() => {}}
            noCopies
            showCounts
            ownedOf={cardCount}
            searchOf={searching ? allEntries.filter(onBoard).length : undefined}
            empty={<Text style={[styles.message, { color: colors.muted }]}>{allEntries.length ? 'No cards match.' : 'No cards yet.'}</Text>}
          />

          {/* Where the prices come from, and who owns the cards' names and pictures */}
          <Footer bottom={insets.bottom} />
        </>
      )}

      {open && <SharedCardWindow card={open.card} price={prices.eachByKey.get(open.key)} currency={prices.currency} onClose={() => setOpenKey(null)} />}
    </View>
    </PriceStoreChoice.Provider>
  );
}

// The small line along the bottom
function Footer({ bottom }: { bottom: number }) {
  const colors = useColors();
  const { store } = pickedPrice(useShownSettings());
  const storeName = PRICE_STORES.find((one) => one.value === store)?.name ?? '';
  return (
    <Text style={[styles.footer, { color: colors.muted, borderTopColor: colors.border, paddingBottom: bottom + 8 }]}>
      Prices: {storeName}. Card names and images belong to their owners.
    </Text>
  );
}

// One card up close: its picture, which printing and what condition, and today's price for one copy
function SharedCardWindow({ card, price, currency, onClose }: {
  card: BinderCard; price: number | null | undefined; currency: 'USD' | 'EUR'; onClose: () => void;
}) {
  const colors = useColors();
  const count = cardCount(card);
  const finish = finishOf(card);
  const about = [
    conditionLabel(conditionOf(card)),
    finish === 'etched' ? 'Etched foil' : finish === 'foil' ? 'Foil' : 'Not foil',
    languageName(card.lang ?? 'en'),
    `${count} ${count === 1 ? 'copy' : 'copies'}`,
  ].join(' · ');
  return (
    <PopupWindow title={card.name} onClose={onClose} buttons={[{ label: 'Close', onPress: onClose }]}>
      <Image source={pictureSource(card.image)} style={styles.picture} contentFit="contain" accessibilityLabel={card.name} />
      <Text style={[styles.message, { color: colors.muted }]}>{card.extra?.['Set name'] ?? card.set.toUpperCase()} · #{card.number}</Text>
      <Text style={[styles.message, { color: colors.muted }]}>{about}</Text>
      <Text style={[styles.price, { color: colors.text }]}>{price === undefined ? 'Looking up the price…' : formatPrice(price, currency)}</Text>
    </PopupWindow>
  );
}

// The page's look: the bar on top, then the heading and search, the cards filling the rest, and the footer
const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  heading: { fontSize: 19, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 14, textAlign: 'center' },
  top: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, zIndex: 10 },
  // The deck's tabs, like the ones on the owner's deck page
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderBottomWidth: 3, marginBottom: -StyleSheet.hairlineWidth },
  tabText: { fontSize: 15, fontWeight: '700' },
  topColumn: { gap: 8, ...TOP_SEARCH_PLACE },
  name: { fontSize: 21, fontWeight: '700' },
  by: { fontSize: 14, flexShrink: 1 },
  byRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 28 },
  picture: { width: '100%', height: 300 },
  price: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  footer: { fontSize: 11, textAlign: 'center', paddingTop: 8, paddingHorizontal: 12, borderTopWidth: 1 },
});
