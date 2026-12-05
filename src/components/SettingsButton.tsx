/* =====================================================================
   THE SETTINGS BUTTON (Home screen, phone size only)
   A gear at the right end of the Home screen's header. On a phone the
   bottom tab bar has Help where Settings used to be, so this is the one
   way in to Settings (and, for an admin, on to the Admin page). It is left
   out when the side menu is showing, because the menu has a Settings item.
   ===================================================================== */

import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { useMenuStyle } from '@/hooks/useMenuStyle';

export default function SettingsButton() {
  const colors = useColors();
  // With the side menu showing, it has its own Settings item
  const hasSideMenu = useMenuStyle() !== 'none';
  if (hasSideMenu) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      hitSlop={8}
      onPress={() => router.navigate('/settings')}
      // Fade a little while pressed, so a finger can see it worked
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Ionicons name="settings-outline" size={24} color={colors.text} />
    </Pressable>
  );
}

// The button's look: a little space from the screen's edge
const styles = StyleSheet.create({
  button: { paddingHorizontal: 8 },
  pressed: { opacity: 0.5 },
});
