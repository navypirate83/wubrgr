/* =====================================================================
   THE − / + STEPPER
   One shared pair of buttons for changing a number (how many copies,
   how many to move) or zooming. It is a rounded bar: a − button, the
   number between (when there is one), and a + button.
   - "value": what to show between the buttons (leave it out for a plain
     − | + pair, like the zoom buttons).
   - "lessDisabled" / "moreDisabled": greys one button out (at the
     smallest or largest number).
   - "compact": a smaller bar, for tight spots.
   - "bordered": false draws no outline (the card screen's plain look).
   - "iconColor": the color of the − and + (the card screen uses orange).
   Each button has its own label for screen readers ("One fewer", ...).
   ===================================================================== */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { FONT } from '@/theme/fonts';
import { ROUND } from '@/theme/radius';

type Props = {
  value?: ReactNode;
  onLess: () => void;
  onMore: () => void;
  lessDisabled?: boolean;
  moreDisabled?: boolean;
  lessLabel?: string;
  moreLabel?: string;
  // What a screen reader says for the number in the middle
  valueLabel?: string;
  compact?: boolean;
  bordered?: boolean;
  iconColor?: string;
};

export default function Stepper({
  value, onLess, onMore, lessDisabled, moreDisabled, lessLabel = 'One fewer', moreLabel = 'One more',
  valueLabel, compact, bordered = true, iconColor,
}: Props) {
  const colors = useColors();
  const color = iconColor ?? colors.text;
  const size = compact ? 17 : 20;
  // One of the two buttons (− or +)
  const button = (icon: 'remove' | 'add', label: string, disabled: boolean | undefined, onPress: () => void) => (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [styles.step, compact ? styles.stepCompact : styles.stepNormal, pressed && styles.pressed, disabled && styles.faded]}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
  return (
    <View style={[styles.bar, compact ? styles.barCompact : styles.barNormal, bordered && { borderWidth: 1, borderColor: colors.border }]}>
      {button('remove', lessLabel, lessDisabled, onLess)}
      {value !== undefined ? (
        <Text style={[styles.value, { color: colors.text }]} accessibilityLabel={valueLabel}>{value}</Text>
      ) : bordered ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
      {button('add', moreLabel, moreDisabled, onMore)}
    </View>
  );
}

// The look: a rounded bar, 40 points tall (30 when compact), buttons a finger wide
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: ROUND.medium, overflow: 'hidden' },
  barNormal: { height: 40 },
  barCompact: { height: 30 },
  step: { alignItems: 'center', justifyContent: 'center', height: '100%' },
  stepNormal: { width: 40 },
  stepCompact: { width: 30 },
  value: { minWidth: 36, textAlign: 'center', fontSize: FONT.body, fontWeight: '700' },
  divider: { width: StyleSheet.hairlineWidth, height: '60%' },
  pressed: { opacity: 0.6 },
  faded: { opacity: 0.4 },
});
