/* =====================================================================
   THE "BREAKS A RULE" MARK
   In a deck, a card that breaks one of the format's rules (banned, too many
   copies, outside the commander's colors...: see lib/deckRules.ts) gets a
   teal border around its picture and a small teal circle with a white "!"
   in its top right corner. The Deck check lists what each rule is. Put this
   inside the box that holds the card's picture; it covers the picture's edge
   and doesn't catch any taps. (A screen reader hears "breaks a rule" in the
   card's own label instead, so the mark itself is skipped.)
   ===================================================================== */

import { StyleSheet, Text, View } from 'react-native';

// Teal, the same in light and dark (it has to stand out from the red "not owned" border and the yellow Game Changer one)
export const RULE_BREAK_TEAL = '#14b8a6';

type Props = {
  radius: number;   // the picture's rounded corners
  width?: number;   // how thick the border is
  size?: number;    // how big the "!" circle is
};

export default function RuleBreakMark({ radius, width = 3, size = 14 }: Props) {
  return (
    <>
      {/* The border */}
      <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { borderWidth: width, borderColor: RULE_BREAK_TEAL, borderRadius: radius }]} />
      {/* The "!" */}
      <View pointerEvents="none" accessible={false} style={[styles.dot, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.mark, { fontSize: Math.max(8, Math.round(size * 0.78)), lineHeight: size }]}>!</Text>
      </View>
    </>
  );
}

// The "!" circle sits over the top right corner, with a thin dark ring so it shows on any picture
const styles = StyleSheet.create({
  dot: { position: 'absolute', top: 2, right: 2, backgroundColor: RULE_BREAK_TEAL, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.55)' },
  mark: { color: '#ffffff', fontWeight: '900', textAlign: 'center' },
});
