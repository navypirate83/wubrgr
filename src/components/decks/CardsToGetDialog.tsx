/* =====================================================================
   THE "CARDS TO GET" WINDOW (a deck's shopping list)
   Opened by the cart button in a deck's toolbar. It lists the cards the
   deck has that are not in your binders, what they cost at the store you
   picked in Settings, and copies the list as plain text for a store or a
   message. It only reads: nothing in the deck or your binders changes.
   - "Also count versions I don't own" (off at first) adds the cards where
     you own another printing, after the cards you don't own at all.
   - "Leave out basic lands" (on at first): nobody buys those one at a time.
   - The main deck, the commander and the sideboard count; the maybe board
     doesn't (it isn't part of the deck).
   - "Copy list": "With versions" gives "1 Sol Ring (CMM) 400", "Names only"
     gives "1 Sol Ring". The window closes after copying and the deck's
     screen says so.
   The work of choosing the cards is in lib/cardsToGet.ts (with tests).
   ===================================================================== */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import AppSwitch from '@/components/AppSwitch';
import PopupWindow from '@/components/PopupWindow';
import Segmented from '@/components/Segmented';
import type { CardEntry } from '@/components/binder/CardList';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import { useSettings } from '@/hooks/useSettings';
import { useColors } from '@/hooks/useTheme';
import { cardsToGet, cardsToGetText, type NeedLine } from '@/lib/cardsToGet';
import { marksFor, type OwnedMap } from '@/lib/deckOwnership';
import type { Deck } from '@/lib/deckStorage';
import { showMessage } from '@/lib/dialogs';
import { formatPrice, pickedPrice, PRICE_STORES } from '@/lib/prices';
import { FONT } from '@/theme/fonts';

type Props = {
  deck: Deck;
  owned: OwnedMap;                       // what is in your binders (see deckOwnership.ts)
  onClose: () => void;
  onCopied: (copies: number) => void;    // the list is on the clipboard (how many cards it had)
};

export default function CardsToGetDialog({ deck, owned, onClose, onCopied }: Props) {
  const colors = useColors();
  const settings = useSettings();

  // The two switches and the way the copied text is written
  const [includeVersions, setIncludeVersions] = useState(false);
  const [leaveOutBasics, setLeaveOutBasics] = useState(true);
  const [textStyle, setTextStyle] = useState<'versions' | 'names'>('versions');

  // Prices for every card of the deck that counts (not just the tab showing behind the window)
  const entries = useMemo<CardEntry[]>(
    () => deck.cards.map((card, index) => ({ key: String(index), card })).filter((entry) => entry.card.zone !== 'maybe'),
    [deck],
  );
  const prices = useBinderPrices(entries);
  const picked = pickedPrice(settings);
  const storeName = `${PRICE_STORES.find((store) => store.value === picked.store)?.name ?? ''} ${picked.label}, ${picked.currency}`;

  // The list itself
  const marks = useMemo(() => marksFor(deck.cards, owned), [deck, owned]);
  const need = useMemo(() => cardsToGet(deck.cards, marks, {
    includeVersions, leaveOutBasics,
    eachOf: (index) => prices.eachByKey.get(String(index)) ?? null,
    // For a version: which printing you own ("you own CMM #400", and how many more there are)
    haveOf: (index) => {
      const prints = owned.get(deck.cards[index].name.trim().toLowerCase()) ?? [];
      if (prints.length === 0) return '';
      const first = prints[0].card;
      return `you own ${first.set.toUpperCase()} #${first.number}${prints.length > 1 ? ` and ${prints.length - 1} more` : ''}`;
    },
  }), [deck, marks, includeVersions, leaveOutBasics, prices.eachByKey, owned]);

  const cardLines = need.lines.filter((line) => line.kind === 'card');
  const versionLines = need.lines.filter((line) => line.kind === 'printing');
  const priceNote = prices.total === null && prices.loading ? 'loading prices…' : prices.failed ? 'prices unavailable' : '';

  async function copy() {
    try {
      await Clipboard.setStringAsync(cardsToGetText(need.lines, textStyle === 'versions'));
      onClose();
      onCopied(need.copies);
    } catch (err) {
      showMessage('Couldn\'t copy', (err as Error).message);
    }
  }

  // One group of lines under its heading
  const group = (title: string, lines: NeedLine[]) => lines.length === 0 ? null : (
    <View style={styles.group}>
      <Text style={[styles.heading, { color: colors.muted }]} accessibilityRole="header">{title} ({lines.reduce((sum, line) => sum + line.count, 0)})</Text>
      {lines.map((line) => (
        <View key={line.index} style={[styles.line, { borderColor: colors.border }]} accessible
              accessibilityLabel={`${line.count} ${line.name}, ${line.set.toUpperCase()} number ${line.number}${line.have ? `, ${line.have}` : ''}, ${line.total === null ? 'no price' : formatPrice(line.total, prices.currency)}`}>
          <Text style={[styles.qty, { color: colors.muted }]}>{line.count}×</Text>
          <View style={styles.what}>
            <Text style={[styles.name, { color: colors.text }]}>{line.name}{line.foil ? ' (foil)' : ''}</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              {[`${line.set.toUpperCase()} · #${line.number}`, line.count > 1 && line.each !== null ? `${formatPrice(line.each, prices.currency)} each` : '', line.have].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Text style={[styles.price, { color: colors.text }]}>{formatPrice(line.total, prices.currency)}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <PopupWindow
      title="Cards to get" onClose={onClose}
      buttons={[
        { label: 'Copy list', onPress: copy, disabled: need.lines.length === 0 },
        { label: 'Close', onPress: onClose, kind: 'secondary' },
      ]}
    >
      {/* The summary: how many cards, about what they cost, and where the prices come from */}
      <Text style={[styles.summary, { color: colors.text }]} accessibilityLiveRegion="polite">
        <Text style={styles.bold}>{need.copies} {need.copies === 1 ? 'card' : 'cards'}</Text>
        {need.total !== null ? <> · about <Text style={styles.bold}>{formatPrice(need.total, prices.currency)}</Text></> : null}
        {priceNote ? ` · ${priceNote}` : ''}
        {need.unpriced > 0 ? ` · ${need.unpriced} with no price` : ''}
        {'\n'}
        <Text style={[styles.small, { color: colors.muted }]}>{deck.name} · prices: {storeName}</Text>
      </Text>

      <View style={styles.switchRow}>
        <Text style={[styles.switchText, { color: colors.text }]}>Also count versions I don't own</Text>
        <AppSwitch value={includeVersions} onValueChange={setIncludeVersions} accessibilityLabel="Also count versions I don't own" />
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.switchText, { color: colors.text }]}>
          Leave out basic lands{need.basicsLeftOut > 0 ? ` (${need.basicsLeftOut})` : ''}
        </Text>
        <AppSwitch value={leaveOutBasics} onValueChange={setLeaveOutBasics} accessibilityLabel="Leave out basic lands" />
      </View>

      {need.lines.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>You own every card in this deck</Text>
          <Text style={[styles.sub, { color: colors.muted }]}>
            Nothing is missing from your binders{need.basicsLeftOut > 0 ? ` (${need.basicsLeftOut} basic lands are left out)` : ''}.
          </Text>
        </View>
      ) : (
        <>
          {group('Cards I don\'t own', cardLines)}
          {group('Versions I don\'t own', versionLines)}
          <Segmented
            surface label="Copy as" value={textStyle} onChange={setTextStyle}
            options={[{ value: 'versions', name: 'With versions' }, { value: 'names', name: 'Names only' }]}
          />
        </>
      )}
    </PopupWindow>
  );
}

// The look: a summary, two switch rows, then the lines (a quantity, the card with a small grey line, the price)
const styles = StyleSheet.create({
  summary: { fontSize: FONT.body, lineHeight: 22 },
  bold: { fontWeight: '700' },
  small: { fontSize: FONT.small },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchText: { flex: 1, fontSize: FONT.body },
  group: { gap: 2 },
  heading: { fontSize: FONT.caption, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 6 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 8, borderBottomWidth: 1 },
  qty: { width: 28, fontSize: FONT.small, paddingTop: 2 },
  what: { flex: 1, minWidth: 0 },
  name: { fontSize: FONT.body },
  sub: { fontSize: FONT.caption },
  price: { fontSize: FONT.body, fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', gap: 4, paddingVertical: 16 },
  emptyTitle: { fontSize: FONT.body, fontWeight: '700' },
});
