/* =====================================================================
   THE FLOATING BAR WHILE BINDERS, LISTS OR DECKS ARE BEING PICKED (the Shelf)
   It floats over the top of the page (so nothing moves when it appears)
   and is the SAME on all three pages: how many are picked (or "Pick items"
   before the first), a small "Select all" link under it, then always these
   five buttons in this order: Edit, Copy, Share, Reset and a red Delete,
   then Done, which drops the picks and ends picking.
   A button that doesn't apply is greyed out, never left out, so the
   buttons never change place from page to page:
     - Edit and Share need exactly ONE picked
     - Copy and Delete need at least one
     - Reset needs at least one and a page that has it (decks have no value to reset)
   The bar floats over the page's search box: "coverHeight" is how tall
   that is, and a cover in the page's colour hides the box (and soaks up
   taps) while the bar sits in the middle of it.
   Each button is an icon with a small word under it. The page decides what
   each one does (and asks before deleting or resetting).
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';

type Props = {
  count: number;                    // how many are picked
  noun: string;                     // "binder", "list" or "deck"
  total: number;                    // how many there are on the page (the "Select all" link hides when all are picked)
  onEdit: () => void;               // only works with exactly one picked
  onCopy: () => void;
  onShare: () => void;              // only works with exactly one picked
  onReset?: () => void;             // left out by a page that has no Reset (decks): the button is greyed
  onDelete: () => void;
  onSelectAll: () => void;
  onDone: () => void;
  busy?: boolean;                   // something is being done: the buttons are greyed out
  coverHeight: number;              // how tall the search box under the bar is (points)
};

// The space above the page's search box (the page's padding), and the little gap under it
const PAGE_TOP = 10;
const BELOW_GAP = 4;

export default function ShelfSelectionBar({ count, noun, total, onEdit, onCopy, onShare, onReset, onDelete, onSelectAll, onDone, busy, coverHeight }: Props) {
  const colors = useColors();

  // One small button: its icon with its word under it. "off" greys it out and stops it being pressed.
  const button = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, opts: { red?: boolean; off?: boolean; muted?: boolean } = {}) => {
    const off = busy || opts.off;
    const tint = opts.red ? colors.error : opts.muted ? colors.muted : colors.text;
    return (
      <Pressable key={label} accessibilityRole="button" accessibilityState={{ disabled: !!off }}
                 accessibilityLabel={`${label}${count > 1 && !opts.off ? ` ${count} ${noun}s` : ''}`}
                 disabled={off} onPress={onPress} style={[styles.button, off && { opacity: 0.35 }]}>
        <Ionicons name={icon} size={22} color={tint} />
        <Text style={[styles.buttonText, { color: tint }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.cover, { backgroundColor: colors.bg, height: PAGE_TOP + coverHeight + BELOW_GAP }]}>
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="toolbar">
      {/* How many are picked, with "Select all" under it */}
      <View style={styles.countBox}>
        <Text style={[styles.count, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite">
          {count === 0 ? 'Pick items' : `${count} selected`}
        </Text>
        {count < total && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Select all ${total} ${noun}s`} onPress={onSelectAll} hitSlop={6}>
            <Text style={[styles.selectAll, { color: colors.accent }]} numberOfLines={1}>Select all</Text>
          </Pressable>
        )}
      </View>
      {button('Edit', 'create-outline', onEdit, { off: count !== 1 })}
      {button('Copy', 'copy-outline', onCopy, { off: count < 1 })}
      {button('Share', 'qr-code-outline', onShare, { off: count !== 1 })}
      {button('Reset', 'refresh-outline', onReset ?? (() => {}), { off: count < 1 || !onReset })}
      {button('Delete', 'trash-outline', onDelete, { red: true, off: count < 1 })}
      {button('Done', 'close', onDone, { muted: true })}
    </View>
    </View>
  );
}

// The look: a rounded bar with a shadow, floating a little in from the edges at the top of the page
const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, justifyContent: 'center', paddingHorizontal: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 1, paddingHorizontal: 8, paddingVertical: 6, borderWidth: 1, borderRadius: ROUND.large, boxShadow: '0px 4px 14px rgba(0,0,0,0.45)', elevation: 8 },
  countBox: { flex: 1, minWidth: 54, justifyContent: 'center' },
  count: { fontSize: FONT.small, fontWeight: '700' },
  selectAll: { fontSize: FONT.caption, fontWeight: '600' },
  button: { alignItems: 'center', gap: 1, paddingHorizontal: 1, paddingVertical: 2, minWidth: 35 },
  buttonText: { fontSize: FONT.caption, fontWeight: '600' },
});
