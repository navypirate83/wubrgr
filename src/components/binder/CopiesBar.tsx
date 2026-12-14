/* =====================================================================
   THE "− 3 +" COPIES BAR
   A dark rounded bar with the number of copies you own in the middle, a
   "−" button on the left and a "+" button on the right (in orange). "−" on the last copy is the card's remove (the
   binder screen asks first). The Grid view lays it over the bottom of each
   card; the List view puts it in each line. "style" says where it goes.
   "slim" is for very narrow pictures (5 or 6 across on a phone): the two
   buttons take less room, so the number between them can still be seen.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { MAX_COPIES } from '@/lib/binderStorage';
import { fixed } from '@/theme/colors';

type Props = {
  name: string;                    // the card's name (read out by screen readers)
  count: number;                   // how many copies are owned
  onFewer: () => void;
  onMore: () => void;
  style?: StyleProp<ViewStyle>;    // where the bar sits, and how wide it is
  slim?: boolean;                  // narrower buttons, for a very narrow picture
};

export default function CopiesBar({ name, count, onFewer, onMore, style, slim }: Props) {
  return (
    <View style={[styles.bar, style]}>
      <Pressable accessibilityRole="button" hitSlop={4}
                 accessibilityLabel={count > 1 ? `One fewer ${name}` : `Remove ${name}`}
                 onPress={onFewer} style={[styles.button, slim && styles.slimButton]}>
        <Text style={styles.glyph}>−</Text>
      </Pressable>
      {/* (up to three digits now: the number shrinks a little if the bar is narrow) */}
      <Text style={[styles.count, slim && styles.slimCount]} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${count} owned`}>{count}</Text>
      <Pressable accessibilityRole="button" hitSlop={4} accessibilityLabel={`One more ${name}`}
                 disabled={count >= MAX_COPIES} onPress={onMore}
                 style={[styles.button, slim && styles.slimButton, count >= MAX_COPIES && styles.disabled]}>
        <Text style={styles.glyph}>+</Text>
      </Pressable>
    </View>
  );
}

// The bar's look
const styles = StyleSheet.create({
  bar: {
    height: 22, borderRadius: ROUND.medium, backgroundColor: 'rgba(0, 0, 0, 0.72)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  button: { width: 24, height: 22, alignItems: 'center', justifyContent: 'center' },
  glyph: { color: fixed.accentOnDark, fontSize: FONT.body, fontWeight: '800', lineHeight: 18 },
  count: { color: '#ffffff', fontSize: FONT.caption, fontWeight: '700', flexShrink: 1, minWidth: 0 },
  disabled: { opacity: 0.35 },
  // The slim bar: thinner buttons and a slightly smaller number
  slimButton: { width: 15 },
  slimCount: { fontSize: FONT.caption },
});
