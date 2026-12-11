/* =====================================================================
   A PRISM SET: THE DECKS TAB
   Which decks share their cards in this set. Tick a Commander deck to put it
   in (it gets the lowest free slot and that slot's color); untick it to take
   it out. Tap a deck's slot to give it another one: only FREE slots can be
   picked (a slot another deck is in is greyed out). Only Commander decks can
   be ticked (PRISM is for Commander for now).
   Above the decks, a box suggests sharing one copy of a commander that leads two or
   more decks of the set (see FamilyPanel.tsx), and shows the families that did.
   Below the decks: a button to forget everything noted as painted (to start
   the marking over). Slot 1 is always the sleeve's top right corner.
   A search box narrows the list by DECK NAME only; Return empties it, then
   scrolls to the best match and pulses it (it doesn't tick it). The Sort
   button orders the decks (see lib/prismDeckSort.ts); whatever the order,
   decks in the set come first, then the other Commander decks, then the rest.
   Moving a deck whose marks are already painted is allowed: paint doesn't move,
   so every card painted for it is listed on the Changes tab (scrape the old
   slot, paint the new one).
   A deck that is already in ANOTHER Prism shows an outlined pill under its name
   for each one (its name, and the side and slot its marks use there). Ticking
   such a deck asks first: "Add anyway" always works, and when its marks there
   are all on one side, the window suggests a slot on the opposite side here.
   ===================================================================== */

import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import PopupWindow from '@/components/PopupWindow';
import Button from '@/components/Button';
import DeckSquare from './DeckSquare';
import FamilyPanel from './FamilyPanel';
import SymbolText from '@/components/SymbolText';
import SearchField, { TOP_SEARCH_PLACE } from '@/components/SearchField';
import Pulse from '@/components/Pulse';
import { ShelfSortButton, useShelfSort } from '@/components/ShelfSort';
import { bestMatch, makeNameFilter } from '@/lib/nameFilter';
import { commonCounts, orderPrismDecks } from '@/lib/prismDeckSort';
import { playedCards } from '@/lib/prismPlan';
import { parseShelfSort } from '@/lib/shelfSort';
import { useColors } from '@/hooks/useTheme';
import { askYesNo, showMessage } from '@/lib/dialogs';
import { hapticTap } from '@/lib/haptics';
import { RADIUS } from '@/theme/colors';
import { deckFormat } from '@/lib/deckFormats';
import type { Deck } from '@/lib/deckStorage';
import {
  MAX_SLOTS, addDeckToSet, addDeckToSetAt, changePrismSet, deckHasPaint, freeSlot, freeSlotOnSide, loadPrismSets, moveDeckSlot,
  paintedCopyCount, removeDeckFromSet, sideOfSlot,
  type PrismSet,
} from '@/lib/prismStorage';
import { cardCountText } from '@/lib/binderStorage';

type Props = {
  tabs: ReactNode;          // the page's four tabs, drawn under the search box
  set: PrismSet;
  decks: Deck[];            // all your decks
  onChange: () => void;     // something changed: read the set again
  search: string;           // what's typed in the search box (the screen keeps it)
  onSearch: (text: string) => void;
  onShowAt: (y: number) => void;   // scroll the page so this far down it can be seen
};

export default function DecksTab({ tabs, set, decks, onChange, search, onSearch, onShowAt }: Props) {
  const colors = useColors();
  // The deck whose slot is being picked (its id), or null
  const [picking, setPicking] = useState<string | null>(null);
  // A deck that is already in another Prism and was just ticked (waiting for the answer to "add it here too?")
  const [asking, setAsking] = useState<Deck | null>(null);

  // The OTHER Prisms each deck is in (and its slot there), so the deck can say so
  const otherSets = loadPrismSets().filter((s) => s.id !== set.id);
  const elsewhere = (deckId: string) => otherSets.flatMap((s) => {
    const entry = s.decks.find((d) => d.deckId === deckId);
    return entry ? [{ name: s.name, slot: entry.slot }] : [];
  });

  const painted = Object.keys(set.painted).length > 0;
  const slotOf = (deckId: string) => set.decks.find((d) => d.deckId === deckId)?.slot;
  // The order chosen with the Sort button
  const { saved } = useShelfSort('prismdecks');
  const choice = parseShelfSort('prismdecks', saved);
  // How many cards each deck has in common with the decks in the set
  const common = commonCounts(
    decks.map((d) => ({ id: d.id, name: d.name, cards: playedCards(d).map((c) => c.name) })),
    new Set(set.decks.map((d) => d.deckId)),
  );
  // In the set first, then the other Commander decks, then the rest; the chosen order applies inside each group
  const others = decks.filter((d) => slotOf(d.id) === undefined);
  const ordered = [
    decks.filter((d) => slotOf(d.id) !== undefined),
    others.filter((d) => d.format === 'commander'),
    others.filter((d) => d.format !== 'commander'),
  ].flatMap((group) => orderPrismDecks(group, choice, slotOf, common));
  // Narrowed to the names that match what's typed
  const shown = makeNameFilter(ordered, (d) => d.name)(search);

  // THE DECK FOUND WITH RETURN: it's scrolled to and pulses until the next touch
  const [found, setFound] = useState<string | null>(null);
  const wrap = useRef<ComponentRef<typeof View>>(null);
  const wrapTop = useRef(0);   // how far down the page this tab starts
  const rows = useRef(new Map<string, ComponentRef<typeof View>>());

  // Return: go to the best matching deck (nothing happens when no name matches)
  function goToFound() {
    const match = shown.length > 0 ? bestMatch(shown, (d) => d.name, search) : undefined;
    if (!match) return;
    onSearch('');
    setFound(match.id);
  }

  // Once the whole list is back, measure where the found deck sits and scroll there
  useEffect(() => {
    if (!found) return;
    const timer = setTimeout(() => {
      wrap.current?.measureInWindow((_x, top) => {
        rows.current.get(found)?.measureInWindow((_rowX, rowTop) => onShowAt(wrapTop.current + rowTop - top));
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [found]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Any touch or click on the tab ends the pulse
  const endPulse = found ? () => setFound(null) : undefined;

  // Tick or untick a deck
  async function toggle(deck: Deck) {
    if (deck.format !== 'commander') return;
    hapticTap();
    if (slotOf(deck.id) === undefined) {
      if (freeSlot(set) === null) { showMessage('The set is full', `A sleeve edge has ${MAX_SLOTS} slots, so a set holds up to ${MAX_SLOTS} decks.`); return; }
      // Already in another Prism: ask first (it can always go ahead), with a suggestion
      if (elsewhere(deck.id).length > 0) { setAsking(deck); return; }
      addDeckToSet(set.id, deck.id);
    } else {
      if (deckHasPaint(set, deck.id)) {
        const yes = await askYesNo(`Take ${deck.name} out?`,
          'Its marks are already painted on sleeves. They stay there until you clear them (the Changes tab lists them). Its slot is free again, but don\'t give the slot to another deck until those marks are cleared.',
          'Take it out', 'Cancel');
        if (!yes) return;
      }
      removeDeckFromSet(set.id, deck.id);
    }
    onChange();
  }

  // Move a deck to a free slot. If its marks are already painted, those sleeves go to the Changes tab.
  function moveTo(deckId: string, slot: number) {
    const sleeves = paintedCopyCount(set, deckId);
    moveDeckSlot(set.id, deckId, slot);
    setPicking(null);
    onChange();
    if (sleeves > 0) {
      showMessage('Slot changed',
        `${sleeves} ${sleeves === 1 ? 'sleeve has' : 'sleeves have'} this deck's marks painted in the old slot. ${sleeves === 1 ? 'It is' : 'They are'} listed on the Changes tab: scrape the old mark off, then paint the new one.`);
    }
  }

  return (
    <View ref={wrap} collapsable={false} style={styles.wrap} onLayout={(e) => { wrapTop.current = e.nativeEvent.layout.y; }}
          onTouchStart={endPulse} onPointerDown={endPulse}>
      {/* The search box (deck names only) with the Sort button beside it */}
      {decks.length > 0 && (
        <View style={[styles.searchRow, TOP_SEARCH_PLACE]}>
          <SearchField
            accessibilityLabel="Search deck names"
            placeholder="Search deck names…"
            value={search}
            onChangeText={(text) => { setFound(null); onSearch(text); }}
            onSubmitEditing={goToFound}
            wrapStyle={styles.searchBox}
          />
          <ShelfSortButton area="prismdecks" />
        </View>
      )}
      {tabs}

      <Text style={[styles.hint, { color: colors.muted }]}>
        Tick the Commander decks that share cards. Each gets a slot and a color. Tap a slot to move a deck to a free one (marks already painted go to the Changes tab).
      </Text>

      {/* A commander that leads several decks of the set: the suggestion, and the families that share one */}
      <FamilyPanel set={set} decks={decks} onChange={onChange} />

      {decks.length > 0 && shown.length === 0 && (
        <Text style={[styles.hint, { color: colors.muted }]}>No deck by that name.</Text>
      )}

      {shown.map((deck) => {
        const slot = slotOf(deck.id);
        const commander = deck.format === 'commander';
        const row = (
          <View style={[styles.deck, { backgroundColor: colors.surface, borderColor: deck.id === found ? colors.accent : 'transparent', opacity: commander || slot !== undefined ? 1 : 0.55 }]}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: slot !== undefined, disabled: !commander }}
              accessibilityLabel={`${deck.name}${commander ? '' : ', not a Commander deck'}`}
              onPress={() => toggle(deck)}
              style={styles.deckMain}
            >
              <View style={[styles.check, { borderColor: slot !== undefined ? colors.accent : colors.border, backgroundColor: slot !== undefined ? colors.accent : 'transparent' }]}>
                {slot !== undefined && <Text style={[styles.checkMark, { color: colors.bg }]}>✓</Text>}
              </View>
              <View style={styles.deckText}>
                <SymbolText style={[styles.deckName, { color: colors.text }]} numberOfLines={1}>{deck.name}</SymbolText>
                <Text style={[styles.deckSub, { color: colors.muted }]}>
                  {commander ? `${cardCountText(deck.cards.reduce((sum, c) => sum + (c.count ?? 1), 0))} · ${deckFormat(deck.format).name}` : 'Not a Commander deck'}
                  {/* Sorting by cards in common: say the number, so you can see why a deck sits where it does */}
                  {commander && choice.sort === 'common' ? ` · ${common.get(deck.id) ?? 0} in common` : ''}
                </Text>
                {/* One pill for each OTHER Prism this deck is already in, with the side its marks are on there */}
                {elsewhere(deck.id).map((other) => (
                  <View key={other.name + other.slot} style={[styles.pill, { borderColor: colors.accent }]}>
                    <SymbolText inline style={[styles.pillText, { color: colors.text }]} numberOfLines={1}>{`In Prism: ${other.name} · side ${sideOfSlot(other.slot)}, slot ${other.slot}`}</SymbolText>
                  </View>
                ))}
              </View>
            </Pressable>
            {slot !== undefined && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${deck.name} is in slot ${slot}. Change its slot.`} onPress={() => setPicking(deck.id)} style={styles.slotButton}>
                <DeckSquare slot={slot} size={26} />
                <Text style={[styles.slotText, { color: colors.muted }]}>Slot {slot}</Text>
              </Pressable>
            )}
          </View>
        );
        // An outer box that stays put (so its place can be measured), pulsing when it's the one found
        return (
          <View key={deck.id} collapsable={false} ref={(view) => { if (view) rows.current.set(deck.id, view); else rows.current.delete(deck.id); }}>
            {deck.id === found ? <Pulse>{row}</Pulse> : row}
          </View>
        );
      })}
      {decks.length === 0 && (
        <Text style={[styles.hint, { color: colors.muted }]}>You have no decks yet. Make a Commander deck on the Decks page, then come back.</Text>
      )}

      {/* Slot 1 is always the sleeve's top right corner */}
      <Text style={[styles.hint, { color: colors.muted }]}>Slot 1 is the top right corner of the sleeve; the slots count from there.</Text>

      {/* Start the marking over */}
      {painted && (
        <Button label="Forget what's painted" icon="refresh-outline" kind="secondary" onPress={async () => {
          const yes = await askYesNo('Forget what\'s painted?',
            'The app will stop counting any card as painted, so everything shows as still to do (marks waiting to be scraped off are forgotten too). Your sleeves aren\'t touched.',
            'Forget it', 'Cancel');
          if (!yes) return;
          changePrismSet(set.id, (s) => ({ ...s, painted: {}, scrape: {}, names: {} }));
          onChange();
        }} />
      )}

      {/* A deck that is already in another Prism: add it here anyway, or (suggested) on the other side of the sleeve */}
      {asking && (() => {
        const others = elsewhere(asking.id);
        // The sides its marks are already on; the suggestion is the side that none of them use
        const used = new Set(others.map((o) => sideOfSlot(o.slot)));
        const opposite = used.size === 1 ? (used.has('A') ? 'B' : 'A') : null;
        const oppositeSlot = opposite ? freeSlotOnSide(set, opposite) : null;
        const names = others.map((o) => o.name).join(' and ');
        const close = () => setAsking(null);
        const add = (slot: number | null) => {
          if (slot === null) addDeckToSet(set.id, asking.id); else addDeckToSetAt(set.id, asking.id, slot);
          close();
          onChange();
        };
        return (
          <PopupWindow title="Already in a Prism" onClose={close}
                       buttons={[
                         { label: 'Cancel', onPress: close, kind: 'secondary' },
                         { label: 'Add anyway', onPress: () => add(null), kind: oppositeSlot === null ? 'primary' : 'secondary' },
                         ...(oppositeSlot !== null && opposite ? [{ label: `Use side ${opposite} (slot ${oppositeSlot})`, onPress: () => add(oppositeSlot) }] : []),
                       ]}>
            <Text style={[styles.hint, { color: colors.text }]}>
              {asking.name} is already in {names}, with its marks on side {[...used].join(' and ')}.
              {opposite && oppositeSlot !== null
                ? ` Suggestion: give it a slot on side ${opposite} here, so its marks here sit on the other side of the sleeve from its marks there.`
                : opposite ? ` Side ${opposite} is full in this set, so it would have to share the same side.` : ' It would have to share a side with marks it already has.'}
            </Text>
          </PopupWindow>
        );
      })()}

      {/* The slot picker */}
      {picking && (
        <PopupWindow title="Choose a slot" onClose={() => setPicking(null)}
                     buttons={[{ label: 'Cancel', onPress: () => setPicking(null), kind: 'secondary' }]}>
          <View style={styles.slotGrid}>
            {Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).map((slot) => {
              const taken = set.decks.some((d) => d.slot === slot);
              const mine = slotOf(picking) === slot;
              return (
                <Pressable
                  key={slot}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: taken && !mine }}
                  accessibilityLabel={`Slot ${slot}${taken && !mine ? ', taken' : ''}`}
                  disabled={taken && !mine}
                  onPress={() => moveTo(picking, slot)}
                  style={[styles.slotCell, { opacity: taken && !mine ? 0.25 : 1, borderColor: mine ? colors.accent : 'transparent' }]}
                >
                  <DeckSquare slot={slot} size={34} />
                </Pressable>
              );
            })}
          </View>
        </PopupWindow>
      )}
    </View>
  );
}

// The look: a column of deck rows, then the corner setting
const styles = StyleSheet.create({
  wrap: { gap: 10 },
  // The search box takes the width the Sort button leaves
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: { flex: 1 },
  hint: { fontSize: 14 },
  // (The border is see-through except on a deck found with the search box)
  deck: { flexDirection: 'row', alignItems: 'center', borderRadius: RADIUS, paddingRight: 10, borderWidth: 2 },
  deckMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 56 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkMark: { fontSize: 14, fontWeight: '800' },
  deckText: { flex: 1, gap: 1 },
  deckName: { fontSize: 15, fontWeight: '700' },
  deckSub: { fontSize: 13 },
  // The little outlined pill that says which other Prism a deck is in
  pill: { alignSelf: 'flex-start', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, marginTop: 4 },
  pillText: { fontSize: 12, fontWeight: '600' },
  slotButton: { alignItems: 'center', gap: 2, padding: 4 },
  slotText: { fontSize: 11 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RADIUS, padding: 12 },
  settingText: { flex: 1, gap: 2 },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  slotCell: { borderWidth: 2, borderRadius: 8, padding: 2 },
});
