/* =====================================================================
   THE X THAT CLOSES A POP-UP
   One small X button, used in the upper right corner of any pop-up that
   has no Close button of its own.
   ===================================================================== */

import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';

// "label" is what a screen reader says ("Close" unless it should say something else, like "Dismiss")
export default function CloseX({ onPress, style, label = 'Close' }: { onPress: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, style]}
    >
      <Ionicons name="close" size={24} color={colors.muted} />
    </Pressable>
  );
}

// A comfortable 32-point square around the X
const styles = StyleSheet.create({
  button: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
