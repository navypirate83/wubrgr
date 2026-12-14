/* =====================================================================
   THE SEGMENTED BAR
   Two or more choices side by side as one rounded bar (like the ones in
   a phone's own settings), the chosen one filled in orange. Used for the
   theme choice, the price store, the Admin People | Health switch and
   the scanner's settings. Screen readers hear a group of radio buttons
   and which one is picked.
   - "options": each has a value, a name, and optionally an Ionicons
     "icon" or a bundled "image" (a require()d picture).
   - "stacked": the picture sits above the name (taller buttons), for
     options that have a bigger picture, like the price stores.
   - "surface": the bar is filled with the box color instead of the page
     color (for a bar sitting straight on the page background).
   ===================================================================== */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { FONT } from '@/theme/fonts';
import { ROUND } from '@/theme/radius';
import { RADIUS } from '@/theme/colors';

export type SegmentedOption<T extends string> = {
  value: T;
  name: string;
  icon?: keyof typeof Ionicons.glyphMap;
  image?: number;
  // What a screen reader says, when the name alone isn't clear enough
  label?: string;
};

export default function Segmented<T extends string>({ label, value, options, onChange, stacked, surface }: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  stacked?: boolean;
  surface?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      accessibilityRole="radiogroup" accessibilityLabel={label}
      style={[styles.bar, { borderColor: colors.border, backgroundColor: surface ? colors.surface : colors.bg }]}
    >
      {options.map((option) => {
        const picked = value === option.value;
        const color = picked ? colors.accentText : colors.text;
        return (
          // One choice: filled orange when picked
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label ?? option.name}
            accessibilityState={{ checked: picked }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment, stacked && styles.stacked,
              picked && { backgroundColor: colors.accent },
              pressed && !picked && { backgroundColor: colors.surfaceHover },
            ]}
          >
            {option.image ? <Image source={option.image} style={styles.image} contentFit="contain" /> : null}
            {option.icon ? <Ionicons name={option.icon} size={18} color={color} /> : null}
            <Text style={[styles.name, { color }]} numberOfLines={1}>{option.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// The bar's look: a rounded outline split into equal parts, each 44 points tall (56 when stacked)
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS, padding: 3, gap: 3, alignSelf: 'stretch' },
  segment: { flex: 1, minHeight: 44, borderRadius: ROUND.small, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  stacked: { minHeight: 56, flexDirection: 'column', gap: 4, paddingHorizontal: 2 },
  image: { width: 22, height: 22 },
  name: { fontSize: FONT.body, fontWeight: '600' },
});
