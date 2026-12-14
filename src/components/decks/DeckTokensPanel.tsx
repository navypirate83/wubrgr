/* =====================================================================
   THE TOKENS PANEL (on the Deck stats screen)
   "Tokens you'll need": every token the deck's cards make, one row each,
   with its picture, what it is, and which cards make it. The picture is the
   token from the same set as the card that makes it. See lib/deckTokens.ts
   for how they are found and hooks/useDeckTokens.ts for the lookups.
   - The switch "Show the same token only once" (on at first) puts a token
     that several cards make on one row; off, a token from two different sets
     gets a row for each.
   - A Copy row is for cards that copy a permanent (Scute Swarm); each card
     says what it copies.
   - "No token card exists for these" lists tokens a card makes that were
     never printed, so you know to bring something to stand in.
   - Tapping a token opens it full size (its window has the X in the corner).
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useColors } from '@/hooks/useTheme';
import AppSwitch from '@/components/AppSwitch';
import PopupWindow from '@/components/PopupWindow';
import { Panel } from '@/components/decks/DeckStatsPanels';
import { useDeckTokens } from '@/hooks/useDeckTokens';
import { imageFor } from '@/lib/cards';
import { pictureSource } from '@/lib/http';
import type { TokenRow } from '@/lib/deckTokens';

// The size of a token's small picture (a card is a little taller than wide)
const PICTURE = { width: 58, height: 81 };

export default function DeckTokensPanel({ cards }: { cards: { name: string; set: string; number: string }[] }) {
  const colors = useColors();
  // Is "Show the same token only once" on? And which token's big picture is open (null: none)
  const [mergeSame, setMergeSame] = useState(true);
  const [open, setOpen] = useState<TokenRow | null>(null);
  const { list, loading, failed } = useDeckTokens(cards, mergeSame);

  // Only the rows and the empty "no card" list matter for the heading's count
  const rows = list?.rows ?? [];
  const missing = list?.missing ?? [];
  const count = rows.length + missing.length;
  const hint = !list ? undefined : count === 0
    ? 'This deck makes no tokens.'
    : `${count} different token${count === 1 ? '' : 's'}. Each picture is the token from the same set as the card that makes it.`;

  return (
    <Panel title="Tokens you'll need" hint={hint}>
      {loading && <Text style={[styles.note, { color: colors.muted }]}>Looking up the tokens…</Text>}
      {failed && <Text style={[styles.note, { color: colors.error }]}>Couldn't look up the tokens. Check your connection, then open this screen again.</Text>}

      {list && count > 0 && (
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.text }]}>Show the same token only once</Text>
          <AppSwitch accessibilityLabel="Show the same token only once" value={mergeSame} onValueChange={setMergeSame} />
        </View>
      )}

      {rows.map((row) => {
        const picture = imageFor(row.card, 0, ['normal', 'large']);
        return (
          <Pressable key={row.key} accessibilityRole="button" accessibilityLabel={`${row.name}, ${row.summary}. Show it full size`} onPress={() => setOpen(row)}
                     style={({ pressed }) => [styles.token, { borderTopColor: colors.border }, pressed && { opacity: 0.6 }]}>
            {picture
              ? <Image source={pictureSource(picture)} style={[PICTURE, styles.picture]} contentFit="cover" accessibilityLabel={`${row.name} token`} />
              : <View style={[PICTURE, styles.picture, styles.blank, { borderColor: colors.border }]}><Text style={{ color: colors.muted, fontSize: FONT.caption }}>{row.name}</Text></View>}
            <View style={styles.tokenText}>
              <Text style={[styles.tokenName, { color: colors.text }]}>{row.name} <Text style={[styles.summary, { color: colors.muted }]}>{row.summary}</Text></Text>
              {row.copyLines.length > 0
                ? row.copyLines.map((line) => <Text key={line} style={[styles.madeBy, { color: colors.text }]}>{line}</Text>)
                : <Text style={[styles.madeBy, { color: colors.text }]}>Made by {row.makers.join(', ')}</Text>}
              <Text style={[styles.setName, { color: colors.muted }]}>{row.setName}</Text>
            </View>
          </Pressable>
        );
      })}

      {/* Tokens a card makes that no token card exists for */}
      {missing.length > 0 && (
        <View style={[styles.missing, { borderTopColor: colors.accent }]}>
          <Text style={[styles.missingTitle, { color: colors.text }]} accessibilityRole="header">No token card exists for these</Text>
          <Text style={[styles.note, { color: colors.muted }]}>These cards make a token that was never printed. You'll need to stand one in yourself.</Text>
          {missing.map((row) => (
            <View key={row.key} style={[styles.token, { borderTopColor: colors.border }]}>
              <View style={[PICTURE, styles.picture, styles.blank, { borderColor: colors.muted, borderStyle: 'dashed', borderWidth: 2 }]} accessibilityElementsHidden>
                <Text style={{ color: colors.muted, fontSize: FONT.heading, fontWeight: '700' }}>?</Text>
              </View>
              <View style={styles.tokenText}>
                <Text style={[styles.tokenName, { color: colors.text }]}>{row.summary}</Text>
                <Text style={[styles.madeBy, { color: colors.text }]}>Made by {row.makers.join(', ')}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* One token, full size */}
      {open && (
        <PopupWindow title={open.name} onClose={() => setOpen(null)}>
          {imageFor(open.card, 0, ['large', 'normal']) && (
            <Image source={pictureSource(imageFor(open.card, 0, ['large', 'normal'])!)} style={styles.big} contentFit="contain" accessibilityLabel={`${open.name} token, full size`} />
          )}
          <Text style={[styles.setName, { color: colors.muted, textAlign: 'center' }]}>{open.setName}</Text>
        </PopupWindow>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: FONT.caption },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
  switchLabel: { fontSize: FONT.small, flexShrink: 1 },
  token: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1 },
  picture: { borderRadius: ROUND.tiny },
  blank: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  tokenText: { flex: 1, gap: 3 },
  tokenName: { fontSize: FONT.body, fontWeight: '700' },
  summary: { fontSize: FONT.small, fontWeight: '400' },
  madeBy: { fontSize: FONT.small },
  setName: { fontSize: FONT.caption },
  missing: { borderTopWidth: 2, paddingTop: 12, marginTop: 2, gap: 4 },
  missingTitle: { fontSize: FONT.body, fontWeight: '700' },
  big: { width: '100%', aspectRatio: 63 / 88 },
});
