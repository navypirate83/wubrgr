/* =====================================================================
   THE "COMBOS" PANEL ON THE DECK STATS SCREEN
   Says whether a Commander deck has two-card combos (Brackets 1 to 3 allow
   none, so any found make the deck at least Bracket 4), and lists them.
   The answer comes from useDeckCombos (the same check as the Power bracket
   window, so the two never disagree). It shows nothing for a deck that has
   no check (not Commander, or no account). When the Settings switch is off
   it says so and points to Settings.
   ===================================================================== */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useTheme';
import { Panel } from '@/components/decks/DeckStatsPanels';
import ComboList from '@/components/decks/ComboList';
import { FONT } from '@/theme/fonts';
import type { ComboState } from '@/hooks/useDeckCombos';

export default function DeckCombosPanel({ on, switchOff, state, retry }: { on: boolean; switchOff: boolean; state: ComboState | null; retry: () => void }) {
  const colors = useColors();
  // No check for this deck: no panel
  if (!on && !switchOff) return null;
  const link = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="link" onPress={onPress}><Text style={{ color: colors.accent, fontSize: FONT.body, textDecorationLine: 'underline' }}>{label}</Text></Pressable>
  );
  return (
    <Panel title="Combos">
      <View style={styles.body}>
        {switchOff ? (
          <>
            <Text style={[styles.line, { color: colors.text }]}>The combo check is off.</Text>
            {link('Turn it on in Settings', () => router.push('/settings'))}
          </>
        ) : !state || state.status === 'checking' ? (
          <Text style={[styles.line, { color: colors.muted }]}>Checking for combos…</Text>
        ) : state.status === 'failed' ? (
          <>
            <Text style={[styles.line, { color: colors.text }]}>Couldn't check for combos.</Text>
            {link('Try again', retry)}
          </>
        ) : state.combos.length === 0 ? (
          <>
            <Text style={[styles.line, { color: colors.text }]}>No two-card combos found.</Text>
            <Text style={{ color: colors.muted, fontSize: FONT.small }}>Checked with Commander Spellbook.</Text>
          </>
        ) : (
          <>
            <Text style={[styles.line, { color: colors.text }]}>
              <Text style={styles.bold}>{state.combos.length} two-card combo{state.combos.length === 1 ? '' : 's'}</Text> · so Bracket 4 or higher
            </Text>
            <ComboList combos={state.combos} />
          </>
        )}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8 },
  line: { fontSize: FONT.body },
  bold: { fontWeight: '700' },
});
