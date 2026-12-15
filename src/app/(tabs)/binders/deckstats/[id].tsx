/* =====================================================================
   DECK STATS (/binders/deckstats/<id>)
   The numbers about one deck, opened from the Deck stats button beside Deck
   check (Back, or the lit-up Decks button, brings you to the deck just as you left it):
     - the average mana value, lands, the deck's price and its priciest card
     - a few plain sentences about what stands out
     - "Combos" (Commander decks): the deck's two-card combos from Commander Spellbook
       (see components/decks/DeckCombosPanel.tsx): right after "What stands out" on a
       phone, and at the top of the right column on a wide window
     - the mana curve, card types, colors and rarity
     - "Tokens you'll need": the tokens the deck's cards make, each from the
       same set as the card that makes it (see components/decks/DeckTokensPanel.tsx)
   Only the main deck and the command zone are counted: the sideboard and the
   maybe board aren't part of the deck. On a wide window the numbers are in a
   column on the left and the tokens on the right; on a phone they're one
   column. Nothing here changes the deck.
   ===================================================================== */

import { PAGE_WIDTHS } from '@/theme/colors';
import { FONT } from '@/theme/fonts';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useTheme';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { useContentWidth } from '@/hooks/useMenuStyle';
import SymbolText from '@/components/SymbolText';
import DeckStatsPanels from '@/components/decks/DeckStatsPanels';
import DeckTokensPanel from '@/components/decks/DeckTokensPanel';
import DeckCombosPanel from '@/components/decks/DeckCombosPanel';
import { useDeckCombos } from '@/hooks/useDeckCombos';
import { hasBrackets } from '@/lib/deckBrackets';
import type { CardEntry } from '@/components/binder/CardList';
import { findDeck, zoneOf, type Deck, type DeckCard } from '@/lib/deckStorage';
import { deckFormat } from '@/lib/deckFormats';
import { deckStatsOf, type StatsEntry } from '@/lib/deckStats';

// The page is never wider than this (points) when it's one column, with this much space around its edge
const PAGE_MAX_WIDTH = PAGE_WIDTHS.standard;
const PAGE_PADDING = 16;
// From this width (the same as the Card Finder's and the Help's) the numbers and the tokens sit side by side
const SPLIT_WIDTH = 1000;

export default function DeckStatsScreen() {
  const colors = useColors();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  // The deck, read again each time the screen comes into view (it may have changed since)
  const [deck, setDeck] = useState<Deck | undefined>(() => findDeck(id));
  useFocusEffect(useCallback(() => { setDeck(findDeck(id)); }, [id]));
  const wide = useContentWidth() >= SPLIT_WIDTH;

  // The cards that count: the main deck and the command zone, each with its spot in the deck as its key
  const entries = useMemo<CardEntry[]>(
    () => (deck?.cards ?? []).map((card, index) => ({ key: String(index), card }))
      .filter((entry) => zoneOf(entry.card as DeckCard) !== 'side' && zoneOf(entry.card as DeckCard) !== 'maybe'),
    [deck],
  );
  // Their prices and details (the same lookup the deck page uses, so it's already remembered)
  const prices = useBinderPrices(entries);
  const stats = useMemo(() => {
    const each: StatsEntry[] = entries.map(({ key, card }) => ({
      card, print: prices.printings?.get(`${card.set}/${card.number}`.toLowerCase()), each: prices.eachByKey.get(key) ?? null,
    }));
    return deckStatsOf(each);
  }, [entries, prices.printings, prices.eachByKey]);
  // The deck's cards for the token lookups
  const tokenCards = useMemo(() => entries.map(({ card }) => ({ name: card.name, set: card.set, number: card.number })), [entries]);

  // The combo check (Commander decks only), asked as soon as this screen is open (see hooks/useDeckCombos.ts)
  const combos = useDeckCombos(deck?.cards, !!deck && hasBrackets(deck.format), true);
  const combosPanel = <DeckCombosPanel on={combos.on} switchOff={combos.switchOff} state={combos.state} retry={combos.retry} />;

  // No such deck (it was deleted, or the address is wrong): back to the decks
  if (!deck) return <Redirect href="/binders/decks" />;

  const numbers = (
    <View style={[styles.column, wide && styles.columnSide]}>
      {/* Which deck this is */}
      <View style={styles.deckLine}>
        <SymbolText style={[styles.deckName, { color: colors.text }]} numberOfLines={2}>{deck.name}</SymbolText>
        <Text style={[styles.deckNote, { color: colors.muted }]}>
          {deckFormat(deck.format).name} · {stats.total} card{stats.total === 1 ? '' : 's'} · main deck and command zone only
        </Text>
      </View>
      {/* On a phone the Combos panel comes right after "What stands out"; on a wide window it heads the right column */}
      <DeckStatsPanels stats={stats} total={prices.total} currency={prices.currency} comboCount={combos.count} afterStands={wide ? undefined : combosPanel} />
    </View>
  );
  const tokens = <View style={[styles.column, wide && styles.columnSide]}>{wide && combosPanel}<DeckTokensPanel cards={tokenCards} /></View>;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.page, wide && styles.pageWide]}>
      {wide ? (
        <View style={styles.split}>{numbers}{tokens}</View>
      ) : (
        <View style={styles.single}>{numbers}{tokens}</View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: PAGE_PADDING, alignItems: 'center' },
  pageWide: { alignItems: 'stretch' },
  single: { width: '100%', maxWidth: PAGE_MAX_WIDTH, gap: 14 },
  split: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  // One column of boxes. Side by side (a wide window) the two columns share the width; stacked (a phone) each is just as tall as its boxes.
  column: { gap: 14, minWidth: 0 },
  columnSide: { flex: 1 },
  deckLine: { gap: 2 },
  deckName: { fontSize: FONT.heading, fontWeight: '700' },
  deckNote: { fontSize: FONT.small },
});
