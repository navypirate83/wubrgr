/* =====================================================================
   THE CONFIRM SHEET
   Slides up from the bottom after a card is scanned (in one-card mode), or
   when a card in the stack's list is tapped to change it. It shows the card's
   picture, its name, its set and collector number, its rarity and type, and
   the price of one copy (with the price store's icon), then one row to adjust it:
   how many (a "− 1 +" box), the finish button (not foil / foil / etched, like
   the Card Finder's) and the language box (just its letters; the list has the
   full names). Under that: the main button (which says where it goes, or "Done"
   when changing a card in the list) and "Wrong printing?" to pick another
   printing of the card. A "LIKELY" tag says the scanner wasn't sure.
   The sheet sits ABOVE the stack list (a higher layer), so a card tapped in the list can
   be changed without leaving the list. While the printing picker is open the sheet steps
   back under it ("behind"), because the picker is drawn on the list's own layer.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import Button from '@/components/Button';
import FinishButton from './FinishButton';
import LanguageBox from './LanguageBox';
import ScanPrice from './ScanPrice';
import { useScanPrices } from '@/hooks/useScanPrices';
import { useColors } from '@/hooks/useTheme';
import { MAX_COPIES } from '@/lib/binderStorage';
import type { ScanItem } from '@/lib/scanner/scanItems';

type Props = {
  item: ScanItem;
  likely?: boolean;                       // the scanner wasn't sure: show the tag
  primaryLabel: string;                   // "Add to binder", or "Done"
  onChange: (item: ScanItem) => void;
  onPrimary: () => void;
  onWrongPrinting?: () => void;           // shown when there are other printings to pick
  onClose: () => void;
  behind?: boolean;                       // the printing picker is open: step back under it
};

export default function ConfirmSheet({ item, likely, primaryLabel, onChange, onPrimary, onWrongPrinting, onClose, behind }: Props) {
  const colors = useColors();
  const p = item.printing;
  // The price of one copy, in the finish picked (nothing until it's known)
  const price = useScanPrices([item]).get(item.id);
  return (
    <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: colors.shadow, zIndex: behind ? 10 : SHEET_LAYER }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.close}>
        <Ionicons name="close" size={22} color={colors.muted} />
      </Pressable>

      <View style={styles.top}>
        {p.image ? <Image source={{ uri: p.image }} style={styles.picture} contentFit="cover" /> : <View style={styles.picture} />}
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{p.name}</Text>
          <Text style={[styles.line, { color: colors.muted }]} numberOfLines={2}>{p.setName} ({p.setCode.toUpperCase()}) #{p.collectorNumber}</Text>
          <Text style={[styles.line, { color: colors.muted }]} numberOfLines={1}>{p.rarity ? `${p.rarity[0].toUpperCase()}${p.rarity.slice(1)} · ` : ''}{p.typeLine.split('//')[0].trim()}</Text>
          {/* Directly under the rarity: the store's icon and the price */}
          {price && <ScanPrice text={price} size={14} />}
          {likely && <Text style={[styles.likely, { color: colors.accent, backgroundColor: `${colors.accent}33` }]}>LIKELY</Text>}
        </View>
      </View>

      <View style={styles.options}>
        {/* How many */}
        <View style={[styles.stepper, { borderColor: colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={item.count <= 1} onPress={() => onChange({ ...item, count: item.count - 1 })} style={[styles.step, item.count <= 1 && styles.faded]}>
            <Ionicons name="remove" size={20} color={colors.text} />
          </Pressable>
          <Text style={[styles.count, { color: colors.text, borderColor: colors.border }]} accessibilityLabel={`${item.count} copies`}>{item.count}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={item.count >= MAX_COPIES} onPress={() => onChange({ ...item, count: item.count + 1 })} style={[styles.step, item.count >= MAX_COPIES && styles.faded]}>
            <Ionicons name="add" size={20} color={colors.text} />
          </Pressable>
        </View>
        <FinishButton printing={p} finish={item.finish} onChange={(finish) => onChange({ ...item, finish })} />
        <LanguageBox value={item.lang} onChange={(lang) => onChange({ ...item, lang })} />
      </View>

      <Button label={primaryLabel} onPress={onPrimary} />
      {onWrongPrinting && (
        <Pressable accessibilityRole="button" onPress={onWrongPrinting} hitSlop={8}>
          <Text style={[styles.wrong, { color: colors.accent }]}>Wrong printing?</Text>
        </Pressable>
      )}
    </View>
  );
}

// The layer the sheet is on: above the stack list and the picker (both 20)
export const SHEET_LAYER = 30;

// The look: a rounded sheet at the bottom, never wider than a phone
const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 560, width: '100%', alignSelf: 'center', borderTopLeftRadius: ROUND.large, borderTopRightRadius: ROUND.large, borderWidth: 1, borderBottomWidth: 0, padding: 14, gap: 12 },
  close: { position: 'absolute', top: 8, right: 10, zIndex: 2 },
  top: { flexDirection: 'row', gap: 12, paddingRight: 24 },
  picture: { width: 84, aspectRatio: 63 / 88, borderRadius: ROUND.small },
  info: { flex: 1, gap: 3, minWidth: 0 },
  name: { fontSize: FONT.heading, fontWeight: '800' },
  line: { fontSize: FONT.small },
  likely: { alignSelf: 'flex-start', fontSize: FONT.caption, fontWeight: '800', letterSpacing: 0.6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: ROUND.pill, overflow: 'hidden', marginTop: 2 },
  options: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: ROUND.medium, height: 36, overflow: 'hidden' },
  step: { width: 34, height: '100%', alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 32, textAlign: 'center', fontSize: FONT.body, fontWeight: '800', borderLeftWidth: 1.5, borderRightWidth: 1.5, lineHeight: 33 },
  faded: { opacity: 0.35 },
  wrong: { textAlign: 'center', fontSize: FONT.small, fontWeight: '700' },
});
