/* =====================================================================
   THE SHARED "NOTHING HERE" PANEL
   One look for every screen that has nothing to show: a picture in a
   soft circle, a bold title, and a line of grey words saying what to do
   next. Each screen gives its own icon and wording, so only the look is
   shared. It matches the Card Finder's "No cards found" panel.
   - "icon" is a picture from the Ionicons set (a magnifying glass for
     "nothing matches your search", for example).
   - "actionLabel" + "onAction" add an optional button under the words
     (a "Clear search" button, so there is always a way out).
   ===================================================================== */

import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Button from '@/components/Button';
import { useColors } from '@/hooks/useTheme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export default function EmptyState({ icon, title, text, actionLabel, onAction }: Props) {
  const colors = useColors();
  return (
    // "accessibilityLiveRegion" makes Android's screen reader read it out
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {/* The picture, in a soft circle */}
      <View style={[styles.circle, { backgroundColor: colors.surfaceHover }]}>
        <Ionicons name={icon} size={36} color={colors.muted} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {text ? <Text style={[styles.text, { color: colors.muted }]}>{text}</Text> : null}
      {actionLabel && onAction ? <Button kind="secondary" label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

// Centered, with room around it; the same sizes as the Card Finder's panels
const styles = StyleSheet.create({
  panel: { alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 40 },
  circle: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  text: { fontSize: 15, textAlign: 'center', lineHeight: 21, maxWidth: 420 },
});
