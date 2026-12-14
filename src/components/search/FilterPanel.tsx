/* =====================================================================
   THE CARD FINDER'S FILTERS PANEL
   Lets you narrow the cards by color (the card's own colors or its color
   identity), card type, mana value, rarity, rules text, power and
   toughness, set, format, finish and look, price and artist. What each
   choice means as a search is worked out in lib/cardFilters.ts.
   It comes in two shapes:
     - FilterPanel: the list of choices itself (a scrolling list).
     - FilterSheet: that list in a full-screen pop-up with a Reset button and a
       big "Show 1,284 cards" button at the bottom. Phones and narrow
       windows use this one, opened by the Filters button beside the search
       box. On a wide screen the panel sits beside the cards instead.
   Set and Format use the same drop-down lists as the rest of the Card
   Finder (see PickerSheet.tsx). Nothing here puts the cursor in a box by
   itself, so the keyboard only opens when you tap a box.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useMemo, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import SearchField from '@/components/SearchField';
import SymbolText from '@/components/SymbolText';
import { PickerButton, PickerSheet, SheetRowText, type Anchor } from '@/components/search/PickerSheet';
import {
  cardCount, FILTER_COLORS, FILTER_FORMATS, FILTER_LOOKS, FILTER_RARITIES, FILTER_TYPES, NO_FILTERS, type ColorMatch, type ColorMode, type Filters,
} from '@/lib/cardFilters';
import { loadSetList } from '@/lib/scryfall';
import { useColors } from '@/hooks/useTheme';
import { RADIUS, SPACE } from '@/theme/colors';

/* ----- Small building blocks ----- */

// A titled group of choices, with a thin line above it
function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.group, { borderTopColor: colors.border }]}>
      <View style={styles.groupHead}>
        <Text style={[styles.groupTitle, { color: colors.text }]} accessibilityRole="header">{title}</Text>
        {note ? <Text style={[styles.note, { color: colors.muted }]}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

// A round chip you tap to switch on or off (a card type, a rarity, a look)
function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.chipText, { color: on ? colors.accentText : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

// A row of choices where exactly one is picked (like Includes / Exactly / Only these)
function Choose<T extends string>({ value, options, onChange, label }: {
  value: T; options: { id: T; label: string }[]; onChange: (id: T) => void; label: string;
}) {
  const colors = useColors();
  return (
    <View style={[styles.choose, { borderColor: colors.border }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option.id)}
            style={[styles.chooseItem, { backgroundColor: on ? colors.accent : colors.surface }]}
          >
            <Text style={[styles.chooseText, { color: on ? colors.accentText : colors.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A box for typing a short filter (uses the app's standard search box, so it has the X)
function Box({ value, onChange, placeholder, label, numeric }: {
  value: string; onChange: (text: string) => void; placeholder: string; label: string; numeric?: boolean;
}) {
  const colors = useColors();
  return (
    <SearchField
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      accessibilityLabel={label}
      keyboardType={numeric ? 'numbers-and-punctuation' : 'default'}
      returnKeyType="done"
      keepCursor={false}
      wrapStyle={styles.boxWrap}
      style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}
    />
  );
}

// Add the text to the list if it isn't there, take it out if it is
const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

// One choice in the Set and Format drop-down lists
type Pick = { code: string; name: string; icon?: string };

// A row of a drop-down: the set's symbol (if it has one), then its name
function PickRow({ item, bold }: { item: Pick; bold?: boolean }) {
  const colors = useColors();
  return (
    <>
      {item.icon ? <Image source={{ uri: item.icon }} style={styles.setIcon} contentFit="contain" tintColor={colors.iconTint} /> : null}
      {item.code && item.icon ? <Text style={[styles.setCode, { color: colors.text }]}>{item.code.toUpperCase()}</Text> : null}
      <SheetRowText text={item.name} bold={bold} />
    </>
  );
}

// A box that opens a drop-down list of choices (Set, Format)
function PickBox({ label, items, current, onChoose, filterable }: {
  label: string; items: Pick[]; current: Pick; onChoose: (item: Pick) => void; filterable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | undefined>(undefined);
  return (
    <>
      <PickerButton accessibilityLabel={`${label}: ${current.name}`} onPress={(box) => { Keyboard.dismiss(); setAnchor(box); setOpen(true); }}>
        <PickRow item={current} />
      </PickerButton>
      {open && (
        <PickerSheet
          anchor={anchor}
          filterable={filterable}
          title={label}
          items={items}
          current={items.find((item) => item.code === current.code) ?? null}
          keyOf={(item) => item.code || 'any'}
          labelOf={(item) => item.name}
          renderRow={(item, isCurrent) => <PickRow item={item} bold={isCurrent} />}
          onPick={(item) => { onChoose(item); setOpen(false); }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/* ----- The list of choices ----- */

const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'identity', label: 'Color identity' },
  { id: 'colors', label: 'Card colors' },
];
const COLOR_MATCHES: { id: ColorMatch; label: string }[] = [
  { id: 'includes', label: 'Includes' },
  { id: 'exactly', label: 'Exactly' },
  { id: 'within', label: 'Only these' },
];

type PanelProps = { filters: Filters; onChange: (filters: Filters) => void };

export function FilterPanel({ filters, onChange }: PanelProps) {
  const colors = useColors();
  // Change one part of the filters
  const set = (changes: Partial<Filters>) => onChange({ ...filters, ...changes });

  // Every set (paper ones only), newest first, for the Set list
  const sets = useQuery({ queryKey: ['set-list'], queryFn: loadSetList, staleTime: 24 * 60 * 60 * 1000 });
  const setItems = useMemo<Pick[]>(() => [
    { code: '', name: 'Any set' },
    ...(sets.data ?? []).filter((s) => !s.digital).sort((a, b) => b.released.localeCompare(a.released))
      .map((s) => ({ code: s.code, name: s.name, icon: s.icon })),
  ], [sets.data]);
  const formatItems = useMemo<Pick[]>(() => [{ code: '', name: 'Any format' }, ...FILTER_FORMATS.map((f) => ({ code: f.code, name: f.name }))], []);
  const currentSet = setItems.find((s) => s.code === filters.set) ?? { code: filters.set ?? '', name: filters.set ? filters.set.toUpperCase() : 'Any set' };
  const currentFormat = formatItems.find((f) => f.code === filters.format) ?? formatItems[0];

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {/* COLORS: the circles pick colors; the two rows below say what they mean */}
      <Group title="Colors">
        <View style={styles.circles}>
          {FILTER_COLORS.map((c) => {
            const on = filters.colors.includes(c);
            return (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={{ W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' }[c]}
                accessibilityState={{ selected: on }}
                onPress={() => set({ colors: toggle(filters.colors, c) })}
                style={[styles.circle, { borderColor: on ? colors.accent : 'transparent', opacity: on || filters.colors.length === 0 ? 1 : 0.45 }]}
              >
                <SymbolText size={32}>{`{${c}}`}</SymbolText>
              </Pressable>
            );
          })}
        </View>
        <Choose label="What the colors mean" value={filters.colorMode} options={COLOR_MODES} onChange={(colorMode) => set({ colorMode })} />
        <Choose label="How the colors match" value={filters.colorMatch} options={COLOR_MATCHES} onChange={(colorMatch) => set({ colorMatch })} />
      </Group>

      {/* CARD TYPE: any of the ticked types, plus words like Elf or Legendary */}
      <Group title="Card type" note="any of these">
        <View style={styles.wrapRow}>
          {FILTER_TYPES.map((type) => (
            <Chip key={type} label={type} on={filters.types.includes(type)} onPress={() => set({ types: toggle(filters.types, type) })} />
          ))}
        </View>
        <Box label="Subtype or supertype" value={filters.subtype} onChange={(subtype) => set({ subtype })} placeholder="Elf, Legendary, Equipment…" />
      </Group>

      {/* MANA VALUE: the total of the casting cost, from ... to ... */}
      <Group title="Mana value">
        <View style={styles.pair}>
          <Box numeric label="Mana value from" value={filters.mvMin} onChange={(mvMin) => set({ mvMin })} placeholder="From" />
          <Text style={[styles.dash, { color: colors.muted }]}>to</Text>
          <Box numeric label="Mana value to" value={filters.mvMax} onChange={(mvMax) => set({ mvMax })} placeholder="To" />
        </View>
      </Group>

      <Group title="Rarity">
        <View style={styles.wrapRow}>
          {FILTER_RARITIES.map((rarity) => (
            <Chip key={rarity} label={rarity[0].toUpperCase() + rarity.slice(1)} on={filters.rarities.includes(rarity)}
                  onPress={() => set({ rarities: toggle(filters.rarities, rarity) })} />
          ))}
        </View>
      </Group>

      <Group title="Rules text" note="words on the card">
        <Box label="Rules text" value={filters.rules} onChange={(rules) => set({ rules })} placeholder="draw a card, flying…" />
      </Group>

      <Group title="Power and toughness" note="3 or >=4">
        <View style={styles.pair}>
          <Box numeric label="Power" value={filters.power} onChange={(power) => set({ power })} placeholder="Power" />
          <Text style={[styles.dash, { color: colors.muted }]}>/</Text>
          <Box numeric label="Toughness" value={filters.toughness} onChange={(toughness) => set({ toughness })} placeholder="Toughness" />
        </View>
      </Group>

      <Group title="Set">
        <PickBox label="Set" filterable items={setItems} current={currentSet} onChoose={(item) => set({ set: item.code || null })} />
      </Group>

      <Group title="Legal in">
        <PickBox label="Format" items={formatItems} current={currentFormat} onChoose={(item) => set({ format: item.code || null })} />
      </Group>

      <Group title="Finish and look">
        <View style={styles.wrapRow}>
          {FILTER_LOOKS.map((look) => (
            <Chip key={look.id} label={look.label} on={filters.looks.includes(look.id)} onPress={() => set({ looks: toggle(filters.looks, look.id) })} />
          ))}
        </View>
      </Group>

      <Group title="Price" note="US dollars">
        <View style={styles.pair}>
          <Box numeric label="Lowest price" value={filters.priceMin} onChange={(priceMin) => set({ priceMin })} placeholder="From" />
          <Text style={[styles.dash, { color: colors.muted }]}>to</Text>
          <Box numeric label="Highest price" value={filters.priceMax} onChange={(priceMax) => set({ priceMax })} placeholder="To" />
        </View>
      </Group>

      <Group title="Artist">
        <Box label="Artist" value={filters.artist} onChange={(artist) => set({ artist })} placeholder="Artist's name" />
      </Group>
    </ScrollView>
  );
}

/* ----- The full-screen pop-up for phones and narrow windows ----- */

export default function FilterSheet({ open, filters, onChange, onClose, total, busy }: PanelProps & {
  open: boolean;
  onClose: () => void;
  // How many cards the search finds now (null while it's loading or nothing is searched)
  total: number | null;
  busy: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const none = JSON.stringify(filters) === JSON.stringify(NO_FILTERS);
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 8) }]}>
        {/* The title and a Close button */}
        <View style={[styles.sheetHead, { borderBottomColor: colors.border }]}>
          <Text style={[styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">Filters</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close the filters" onPress={onClose} hitSlop={6} style={styles.close}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>

        <FilterPanel filters={filters} onChange={onChange} />

        {/* Reset, and the button that shows the cards (it says how many there are) */}
        <View style={[styles.sheetFoot, { borderTopColor: colors.border, backgroundColor: colors.bg, paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset all the filters"
            disabled={none}
            onPress={() => onChange(NO_FILTERS)}
            style={[styles.reset, { borderColor: colors.border, backgroundColor: colors.surface }, none && styles.faded]}
          >
            <Text style={[styles.resetText, { color: colors.text }]}>Reset</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.show, { backgroundColor: colors.accent }, pressed && styles.pressed]}
          >
            <Text style={[styles.showText, { color: colors.accentText }]}>
              {busy ? 'Searching…' : total === null ? 'Show the cards' : `Show ${cardCount(total)}`}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// The look of it all
const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.xl },
  group: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.m, gap: SPACE.s },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.s },
  groupTitle: { fontSize: FONT.body, fontWeight: '700' },
  note: { fontSize: FONT.caption },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: ROUND.pill, paddingHorizontal: 12, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: FONT.small, fontWeight: '600' },
  circles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  circle: { width: 40, height: 40, borderRadius: ROUND.large, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  choose: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS, overflow: 'hidden', alignSelf: 'flex-start' },
  chooseItem: { paddingHorizontal: 12, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  chooseText: { fontSize: FONT.small, fontWeight: '600' },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dash: { fontSize: FONT.small },
  boxWrap: { flex: 1, minWidth: 0 },
  box: { minHeight: 44, paddingLeft: 12, borderWidth: 1, borderRadius: RADIUS, fontSize: FONT.body },
  setIcon: { width: 20, height: 20, flexShrink: 0 },
  setCode: { flexShrink: 0, fontSize: FONT.small, fontWeight: '600', fontFamily: 'monospace' },
  pressed: { opacity: 0.6 },
  faded: { opacity: 0.45 },
  sheet: { flex: 1 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE.l, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { flex: 1, fontSize: FONT.heading, fontWeight: '700', paddingVertical: SPACE.s },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  sheetFoot: { flexDirection: 'row', gap: SPACE.s, paddingHorizontal: SPACE.l, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  reset: { minHeight: 48, paddingHorizontal: 18, borderWidth: 1, borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  resetText: { fontSize: FONT.body, fontWeight: '600' },
  show: { flex: 1, minHeight: 48, borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  showText: { fontSize: FONT.body, fontWeight: '700' },
});
