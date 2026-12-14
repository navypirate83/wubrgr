/* =====================================================================
   THE TWO EXTRA CONTROLS ON A SHARED PAGE
   - StoreDropBox: which store's prices to look at (a small box that drops a
     list down, the same kind as the Card Finder's), left of the Sort button
   - HeadersSwitch: show or hide the bars between groups of cards
   Both only change what this visit shows; no settings are saved.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppSwitch from '@/components/AppSwitch';
import { Image } from 'expo-image';
import { PickerButton, PickerSheet, type Anchor } from '@/components/search/PickerSheet';
import { STORE_ICONS } from '@/components/settings/PriceStorePicker';
import { useColors } from '@/hooks/useTheme';
import { PRICE_STORES, type PriceStore } from '@/lib/prices';

// The store box: just the store's little logo and a down arrow, so it fits beside the other buttons
export function StoreDropBox({ store, onPick }: { store: PriceStore; onPick: (store: PriceStore) => void }) {
  const colors = useColors();
  // Where the box is on screen while the list is open (null: closed)
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const current = PRICE_STORES.find((one) => one.value === store) ?? PRICE_STORES[0];

  return (
    <>
      <PickerButton accessibilityLabel={`Prices from ${current.name}. Tap to change.`} onPress={setAnchor} style={styles.wrap} boxStyle={styles.box}>
        <Image source={STORE_ICONS[current.value]} style={styles.icon} contentFit="contain" />
      </PickerButton>
      {anchor && (
        <PickerSheet
          title="Prices from"
          anchor={anchor}
          items={PRICE_STORES}
          current={current}
          keyOf={(item) => item.value}
          labelOf={(item) => item.name}
          renderRow={(item) => (
            <View style={styles.row}>
              <Image source={STORE_ICONS[item.value]} style={styles.icon} contentFit="contain" />
              <Text style={[styles.name, { color: colors.text }]}>{item.name} ({item.currency === 'EUR' ? '€' : '$'})</Text>
            </View>
          )}
          onPick={(item) => { onPick(item.value); setAnchor(null); }}
          onClose={() => setAnchor(null)}
        />
      )}
    </>
  );
}

// The on/off switch for the group header bars
export function HeadersSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const colors = useColors();
  return (
    <View style={styles.headers}>
      <Text style={[styles.label, { color: colors.muted }]}>Headers</Text>
      <AppSwitch accessibilityLabel="Show group headers" value={on} onValueChange={onChange} />
    </View>
  );
}

// The look: the store box is as short as the buttons beside it
const styles = StyleSheet.create({
  wrap: { flexGrow: 0, flexShrink: 0 },
  box: { height: 30, minHeight: 30, paddingHorizontal: 6, paddingVertical: 0, gap: 3, borderRadius: ROUND.small },
  icon: { width: 18, height: 18, borderRadius: ROUND.tiny, backgroundColor: '#ffffff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: FONT.body },
  headers: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: FONT.small, fontWeight: '600' },
});
