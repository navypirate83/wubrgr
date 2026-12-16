/* =====================================================================
   A HEADER BAR BETWEEN GROUPS OF CARDS
   In the List and Grid views, the cards are split into groups by how
   they're sorted (see "headerFor" in lib/binderSort.ts), and this is the
   little bar that goes above each group. It says what the group is, then
   (in the deck, list and binder views) how many copies are in it, then
   a thin line carries on to the right edge:
     - letters, type names and "Unknown": the words
     - color and mana value: Scryfall's mana symbols ({W}{U}, {C}, {3})
     - Lands: a little mountain picture
     - set: the set's symbol, its code, and its name
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import SymbolText from '@/components/SymbolText';
import { useColors } from '@/hooks/useTheme';
import { manaSymbolGroups } from '@/lib/cards';
import { pictureSource } from '@/lib/http';
import type { SortHeader } from '@/lib/binderSort';

// The little mountain picture for Lands (plain lines, recolored to suit the theme)
const MOUNTAIN_PICTURE = require('../../../assets/images/land-mountain.svg') as number;

// How tall a bar is (the grid needs to know this exactly to place its rows)
export const HEADER_HEIGHT = 34;

// What a screen reader says for a bar ("White and Blue", "Mana value 3")
const COLOR_WORDS: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' };
function spokenName(header: SortHeader): string {
  switch (header.kind) {
    case 'text': return header.text;
    case 'land': return 'Lands';
    case 'set': return `${header.code} ${header.name}`.trim();
    default: {
      const symbols = manaSymbolGroups(header.cost)[0]?.map((s) => s.symbol) ?? [];
      // A hybrid symbol ({R/W}) is read out as "Red or White hybrid"
      const word = (s: string) => (s.includes('/') ? `${s.split('/').map((c) => COLOR_WORDS[c] ?? c).join(' or ')} hybrid` : COLOR_WORDS[s] ?? s);
      return /^\d+$/.test(symbols[0] ?? '') ? `Mana value ${symbols[0]}` : symbols.map(word).join(' and ');
    }
  }
}

type Props = {
  header: SortHeader;
  setIcon?: string;        // for a set bar: the set's symbol picture, once it has downloaded
  // Collapsing: give "onToggle" to make the bar a button that hides or shows its group's cards.
  // "collapsed" says which way it is now, and "count" is how many cards are in the group.
  collapsed?: boolean;
  onToggle?: () => void;
  count?: number;
  unit?: string;           // what is counted ("deck", "card"): shown after the number, with an s when it isn't 1
  // Total copies in the group (a card you have 4 of counts 4). Shown in quiet grey right after the
  // group's name, before the thin line, e.g. "Creature 24". Used by the deck, list and binder views.
  total?: number;
};

export default function SortHeaderBar({ header, setIcon, collapsed, onToggle, count, unit = 'card', total }: Props) {
  const colors = useColors();
  const bar = (
    <View style={styles.bar} accessible={!onToggle} accessibilityRole={onToggle ? undefined : 'header'} accessibilityLabel={onToggle ? undefined : spokenName(header)}>
      {/* A bar that can collapse shows a small arrow: down when open, right when collapsed */}
      {onToggle && <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-down'} size={16} color={colors.muted} />}
      {/* What the group is */}
      {header.kind === 'text' && <SymbolText style={[styles.text, { color: colors.text }]}>{header.text}</SymbolText>}
      {header.kind === 'land' && <Image source={MOUNTAIN_PICTURE} style={styles.mountain} contentFit="contain" tintColor={colors.iconTint} />}
      {header.kind === 'mana' && (
        <View style={styles.symbols}>
          {manaSymbolGroups(header.cost)[0]?.map((s, i) => (
            <Image key={i} source={pictureSource(s.url)} style={styles.symbol} contentFit="contain" />
          ))}
        </View>
      )}
      {header.kind === 'set' && (
        <View style={styles.symbols}>
          {setIcon ? <Image source={{ uri: setIcon }} style={styles.setIcon} contentFit="contain" tintColor={colors.iconTint} /> : null}
          <Text style={[styles.text, { color: colors.text }]}>{header.code}</Text>
          {header.name ? <Text style={[styles.setName, { color: colors.muted }]} numberOfLines={1}>{header.name}</Text> : null}
        </View>
      )}
      {/* How many copies are in the group, right after its name (same quiet grey as the Shelf's counts) */}
      {total !== undefined && <Text style={[styles.count, { color: colors.muted }]} accessibilityLabel={`${total} ${total === 1 ? 'card' : 'cards'}`}>{total}</Text>}
      {/* The thin line that carries on to the right edge */}
      <View style={[styles.line, { backgroundColor: colors.border }]} />
      {/* How many cards are in the group (shown on bars that can collapse) */}
      {onToggle && count !== undefined && <Text style={[styles.count, { color: colors.muted }]}>{count}{unit !== 'card' ? ` ${unit}${count === 1 ? '' : 's'}` : ''}</Text>}
    </View>
  );
  // A collapsible bar is a button: tap it to hide or show the group's cards
  if (!onToggle) return bar;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={`${spokenName(header)}, ${count ?? 0} ${count === 1 ? unit : unit + 's'}. ${collapsed ? 'Tap to show them.' : 'Tap to hide them.'}`}
      onPress={onToggle}
    >
      {bar}
    </Pressable>
  );
}

// The look: the group's name or symbols on the left, then the line
const styles = StyleSheet.create({
  bar: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { fontSize: FONT.body, fontWeight: '700' },
  symbols: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  symbol: { width: 22, height: 22 },
  mountain: { width: 30, height: 20 },
  setIcon: { width: 20, height: 20, marginRight: 2 },
  setName: { fontSize: FONT.small, flexShrink: 1, marginLeft: 4 },
  count: { fontSize: FONT.small, fontWeight: '600' },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2, minWidth: 12 },
});
