/* =====================================================================
   THE SHARED "NOTHING HERE" PANEL
   One look for every screen that has nothing to show, is still loading
   or has hit a problem. Each screen gives its own words (and picture),
   so only the look is shared. It matches the Card Finder's panels.
   - empty (the default): a picture in a soft circle, a bold title, and
     a line of grey words saying what to do next.
   - "loading": a spinning wheel instead of the picture.
   - "error": a red-edged box, with a "Try again" style button.
   - "icon" is a picture from the Ionicons set; "picture" is one of the
     app's own drawings (like the deck box) and is used instead.
   - "actionLabel" + "onAction" add an optional button under the words
     (a "Clear search" button, so there is always a way out).
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import Button from '@/components/Button';
import { useColors } from '@/hooks/useTheme';
import { RADIUS } from '@/theme/colors';

type Props = {
  icon?: keyof typeof Ionicons.glyphMap;
  // One of the app's own drawings (a require()d picture) and the size to draw it
  picture?: { source: number; width: number; height: number };
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
  // The button's own small picture (like the circling arrows on "Try again")
  actionIcon?: keyof typeof Ionicons.glyphMap;
  // Something is still loading: show the spinning wheel
  loading?: boolean;
  // Something went wrong: red edge
  error?: boolean;
};

export default function EmptyState({ icon, picture, title, text, actionLabel, onAction, actionIcon, loading, error }: Props) {
  const colors = useColors();
  return (
    // "accessibilityLiveRegion" makes Android's screen reader read it out
    <View
      style={[styles.panel, error && { borderWidth: 1.5, borderRadius: RADIUS, borderColor: colors.error, backgroundColor: colors.surface, marginTop: 12 }]}
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? 'alert' : undefined}
    >
      {loading ? (
        <ActivityIndicator size="large" color={colors.accent} />
      ) : (
        // The picture, in a soft circle (no circle on an error: the red edge says it)
        <View style={[styles.circle, !error && { backgroundColor: colors.surfaceHover }]}>
          {picture ? (
            <Image source={picture.source} style={{ width: picture.width, height: picture.height }}
                   contentFit="contain" tintColor={colors.muted} accessible={false} />
          ) : icon ? (
            <Ionicons name={icon} size={error ? 44 : 36} color={error ? colors.error : colors.muted} />
          ) : null}
        </View>
      )}
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {text ? <Text style={[styles.text, { color: colors.muted }]}>{text}</Text> : null}
      {actionLabel && onAction ? <Button kind={error ? 'primary' : 'secondary'} icon={actionIcon} label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

// Centered, with room around it; the same sizes as the Card Finder's panels
const styles = StyleSheet.create({
  panel: { alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 40 },
  circle: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FONT.heading, fontWeight: '700', textAlign: 'center' },
  text: { fontSize: FONT.body, textAlign: 'center', lineHeight: 22, maxWidth: 420 },
});
