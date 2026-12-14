/* =====================================================================
   THE FILTER CHIPS UNDER THE SEARCH BOX
   One small chip for each filter that is switched on ("Creature",
   "Mana value up to 4"...). Tap a chip's X to switch just that filter off.
   "Clear all" switches them all off. With no filter on, nothing shows.
   A chip's words may hold symbol codes like {G}, which are drawn as symbols.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import SymbolText from '@/components/SymbolText';
import { filterChips, NO_FILTERS, type Filters } from '@/lib/cardFilters';
import { useColors } from '@/hooks/useTheme';
import { PAGE_WIDTH } from '@/components/search/SearchBox';

export default function ActiveFilters({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const colors = useColors();
  const chips = filterChips(filters);
  if (chips.length === 0) return null;
  return (
    <View style={styles.row}>
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          accessibilityRole="button"
          accessibilityLabel={`Remove filter: ${chip.label.replace(/[{}]/g, '')}`}
          onPress={() => onChange(chip.without)}
          style={({ pressed }) => [styles.chip, { backgroundColor: colors.surfaceHover, borderColor: colors.border }, pressed && styles.pressed]}
        >
          <SymbolText inline size={16} style={[styles.chipText, { color: colors.text }]}>{chip.label}</SymbolText>
          <Ionicons name="close" size={15} color={colors.muted} />
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Clear all the filters" onPress={() => onChange(NO_FILTERS)} style={styles.clear}>
        <Text style={[styles.clearText, { color: colors.accent }]}>Clear all</Text>
      </Pressable>
    </View>
  );
}

// The chips wrap onto more lines when they don't fit, lined up with the search box
const styles = StyleSheet.create({
  row: {
    width: '100%', maxWidth: PAGE_WIDTH + 32, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    gap: 6, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 2,
  },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: ROUND.pill, paddingLeft: 11, paddingRight: 8, minHeight: 32 },
  chipText: { fontSize: FONT.small },
  pressed: { opacity: 0.6 },
  clear: { paddingHorizontal: 6, minHeight: 32, justifyContent: 'center' },
  clearText: { fontSize: FONT.small, fontWeight: '600' },
});
