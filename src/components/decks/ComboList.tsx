/* =====================================================================
   THE LIST OF A DECK'S TWO-CARD COMBOS
   One box per combo: its two cards, what it does, and a link to it on
   Commander Spellbook; then the credit line they ask for. Used by the Power
   bracket window and by the Combos panel on the Deck stats screen, so the two
   always say the same thing. (What a combo does can hold mana symbols, so
   it's drawn with SymbolText.)
   ===================================================================== */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useTheme';
import SymbolText from '@/components/SymbolText';
import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { openLink } from '@/lib/links';
import type { Combo } from '@/lib/combos';

export default function ComboList({ combos }: { combos: Combo[] }) {
  const colors = useColors();
  return (
    <View style={styles.list}>
      {combos.map((c) => (
        <View key={c.id} style={[styles.box, { borderColor: colors.border }]}>
          <Text style={[styles.cards, { color: colors.text }]}>{c.cards.join(' + ')}</Text>
          {c.produces.length > 0 && <SymbolText inline style={{ color: colors.muted, fontSize: FONT.small }}>{c.produces.join(', ')}</SymbolText>}
          <Pressable accessibilityRole="link" accessibilityLabel={`See ${c.cards.join(' and ')} on Commander Spellbook (opens a browser)`} onPress={() => openLink(c.url)}>
            <Text style={{ color: colors.accent, fontSize: FONT.small, textDecorationLine: 'underline' }}>See on Commander Spellbook</Text>
          </Pressable>
        </View>
      ))}
      <Text style={[styles.credit, { color: colors.muted }]}>
        Combos come from Commander Spellbook (commanderspellbook.com). They are written by its community, so they can be wrong or out of date.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  box: { borderWidth: 1, borderRadius: ROUND.medium, paddingVertical: 8, paddingHorizontal: 12, gap: 3 },
  cards: { fontSize: FONT.body, fontWeight: '600' },
  credit: { fontSize: FONT.small, textAlign: 'center' },
});
