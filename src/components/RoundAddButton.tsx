/* =====================================================================
   THE RED "+" BUTTON
   A red circle with a "+" in it, floating in the bottom right corner over
   whatever is on the page. It is the app's one way of saying "add": a
   card inside a binder or a list, or a new binder, list, deck or PRISM set
   on The Shelf. The screen using it says what it adds (for screen readers)
   and what happens when it's tapped.
   ===================================================================== */

import { Pressable, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';

// The circle's size, how far it sits from the corner, and its red (the
// same in the light and dark themes)
const SIZE = 56;
const MARGIN = 16;
const RED = '#d62828';

// A page that scrolls leaves this much room at its end, so its last item can be scrolled up past the button
export const ADD_BUTTON_ROOM = SIZE + MARGIN * 2;

type Props = {
  label: string;        // what it adds, like "Add list" (read out by screen readers)
  hint?: string;        // what happens next, also for screen readers
  onPress: () => void;
  disabled?: boolean;   // greyed out while something is already being added
};

export default function RoundAddButton({ label, hint, onPress, disabled }: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: RED, boxShadow: colors.cardShadow }, (pressed || disabled) && styles.faded]}
    >
      <Ionicons name="add" size={32} color="#ffffff" />
    </Pressable>
  );
}

// The look: a round red button pinned to the bottom right
const styles = StyleSheet.create({
  button: {
    position: 'absolute', right: MARGIN, bottom: MARGIN, width: SIZE, height: SIZE, borderRadius: SIZE / 2,
    alignItems: 'center', justifyContent: 'center', zIndex: 30,
  },
  faded: { opacity: 0.7 },
});
