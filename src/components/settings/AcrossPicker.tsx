/* =====================================================================
   THE "CARDS ACROSS" PICKER (Settings → Collection)
   How many cards sit side by side in the Grid view: a − button, the
   number, and a + button (easier with a finger than typing a number). There
   are two of these in Settings: one for a phone-sized window (1 to 6 across)
   and one for a wide screen (2 to 12). Pinching the grid (or the − and +
   buttons on the website) changes the same number.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { acrossRangeFor, cardsAcrossFor, onCardsAcrossChange, setCardsAcrossFor } from '@/lib/binderView';
import { useColors } from '@/hooks/useTheme';
import { SPACE } from '@/theme/colors';

export default function AcrossPicker({ size }: { size: 'phone' | 'wide' }) {
  const colors = useColors();
  // The number now (it redraws by itself when the pinch or the zoom buttons change it)
  const value = useSyncExternalStore(onCardsAcrossChange, () => cardsAcrossFor(size), () => cardsAcrossFor(size));
  const { min, max } = acrossRangeFor(size);
  const label = size === 'phone' ? 'Cards across on a phone' : 'Cards across on a wide screen';

  // One round − or + button (greyed out at the end of the range)
  function stepButton(icon: 'remove' | 'add', enabled: boolean, change: number, name: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label.toLowerCase()}`}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        onPress={() => setCardsAcrossFor(size, value + change)}
        style={({ pressed }) => [
          styles.stepButton,
          { borderColor: colors.border, backgroundColor: pressed ? colors.surfaceHover : colors.surface },
          !enabled && styles.disabled,
        ]}
      >
        <Ionicons name={icon} size={22} color={colors.accent} />
      </Pressable>
    );
  }

  return (
    // Screen readers treat it as one "adjustable" control: swiping up or down changes the number
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') setCardsAcrossFor(size, value + 1);
        else setCardsAcrossFor(size, value - 1);
      }}
    >
      {stepButton('remove', value > min, -1, 'Fewer')}
      <Text style={[styles.number, { color: colors.text }]}>{value} across</Text>
      {stepButton('add', value < max, 1, 'More')}
    </View>
  );
}

// The look: the two round buttons with the number between them
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  stepButton: { width: 44, height: 44, borderRadius: ROUND.large, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  number: { minWidth: 90, textAlign: 'center', fontSize: FONT.heading, fontWeight: '700' },
});
