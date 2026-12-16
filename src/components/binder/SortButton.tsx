/* =====================================================================
   THE SORT BUTTON
   A small button that shows the sort in use and drops a menu down from
   itself listing every way to sort. Tapping an option sorts that way and
   closes the menu; tapping the one already in use reverses it (price highest
   first, then lowest first...), for the sorts that can be reversed. Tapping
   anywhere else closes the menu.
   It's used by the ViewSwitch (inside an opened binder, list or deck) and by
   PRISM's Cards tab, each with its own list of sorts and its own remembered
   choice (the screen says what to do when one is picked).
   Binders, card lists and decks add a second list at the bottom of the menu, "Then by", that puts
   cards in order when the main sort can't tell them apart (two cards of one type, say). It works
   like the first list: tap one to use it, tap it again to reverse it, or pick "Nothing extra" to
   switch it off. It leaves out whatever is picked on top. When one is on, the button shows its
   little picture after a small arrow, and its border turns orange. A tall menu scrolls.
   The button is kept small so the buttons beside it all fit on one line: it shows
   just a little picture that suits the sort in use (a price tag for price, a
   paint palette for colour...), a tiny arrow when the sort can be reversed (down
   in its usual order, up when reversed) and the drop-down arrow. The menu shows
   the same pictures beside each name, and the full name is read out for screen readers.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { RADIUS } from '@/theme/colors';

// A picture for each way to sort, chosen to fit its name. A sort that isn't listed gets the plain
// up-and-down arrows.
type IconName = ComponentProps<typeof Ionicons>['name'];
const SORT_ICONS: Record<string, IconName> = {
  name: 'text',                  // the letters of the name
  added: 'add-circle',           // when a card was added
  price: 'pricetag',             // a price tag
  color: 'color-palette',        // a paint palette
  set: 'albums',                 // the sets, like a row of albums
  type: 'shapes',                // different kinds of shape
  rarity: 'diamond',             // a gem: the rarer the better
  value: 'water',                // a drop, like a mana symbol
  shared: 'copy',               // a card that appears more than once
  decks: 'layers',               // a pile of decks
  sharing: 'qr-code',            // what you are sharing, like the Share button
  mine: 'hand-left',             // put in order by hand
  used: 'time',                  // when it was last opened
  made: 'sparkles',              // brand new
  cards: 'file-tray-full',       // a full tray of cards
  format: 'trophy',              // the format you play
  legal: 'shield-checkmark',     // is the deck legal
  bracket: 'podium',             // the power level
  missing: 'alert-circle',       // cards you don't have yet
  work: 'construct',             // work waiting to be done
  slot: 'grid',                  // the slots along a sleeve (PRISM's Decks tab)
  page: 'library',               // the order of the Decks page
  common: 'git-compare',         // cards two decks both have
};
const iconFor = (value: string): IconName => SORT_ICONS[value] ?? 'swap-vertical';

// One way to sort: its value, its name in the menu and its short word on the
// button, in its usual direction and (when it can be reversed) the other way
export type SortChoice = {
  value: string;
  name: string;
  short: string;
  reversedName?: string;     // none: this sort can't be reversed
  reversedShort?: string;
};

type Props = {
  sort: string;              // the one in use
  reversed: boolean;         // it's the other way round
  options: SortChoice[];     // every way to sort, in the order the menu lists them
  onChoose: (sort: string) => void;
  // The "then by" part (leave all four out for a menu without it, like PRISM's)
  thenOptions?: SortChoice[];     // the sorts it offers
  then?: string;                  // the one in use ("none": nothing extra)
  thenReversed?: boolean;
  onChooseThen?: (sort: string) => void;
};

export default function SortButton({ sort, reversed, options, onChoose, thenOptions, then = 'none', thenReversed = false, onChooseThen }: Props) {
  const colors = useColors();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const current = options.find((s) => s.value === sort) ?? options[0];
  // The sort's name and short word the way round it's in now
  const flipped = reversed && current.reversedName !== undefined;
  const currentName = flipped ? current.reversedName ?? current.name : current.name;
  // Can this sort be turned round? (Then the button shows which way it's going.)
  const canReverse = current.reversedName !== undefined;
  // The "then by" sorts on offer (not the one on top) and the one in use (it counts only if it isn't the main sort)
  const thenList = (thenOptions ?? []).filter((t) => t.value !== sort);
  const activeThen = thenList.find((t) => t.value === then);
  const thenFlipped = !!activeThen && thenReversed && activeThen.reversedName !== undefined;
  const thenName = activeThen ? (thenFlipped ? activeThen.reversedName ?? activeThen.name : activeThen.name) : '';

  // The button (measured, so the menu can drop down right under it) and where
  // the menu is (null: closed)
  const button = useRef<ComponentRef<typeof View>>(null);
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  function openMenu() {
    button.current?.measureInWindow((x, y, width, height) => {
      setMenu({ top: y + height + 4, right: Math.max(8, windowWidth - (x + width)) });
    });
  }

  return (
    <>
      <View ref={button} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sorted by ${currentName}${activeThen ? `, then ${thenName}` : ''}. Tap to change.`}
          accessibilityState={{ expanded: menu !== null }}
          onPress={openMenu}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.surface, borderColor: activeThen ? colors.accent : colors.border }, pressed && styles.pressed]}
        >
          <Ionicons name={iconFor(current.value)} size={16} color={colors.muted} />
          {canReverse && <Ionicons name={flipped ? 'arrow-up' : 'arrow-down'} size={11} color={colors.muted} />}
          {/* A "then by" sort in use: a small arrow, then its picture (and which way it goes, if it can) */}
          {activeThen && <Ionicons name="chevron-forward" size={10} color={colors.muted} />}
          {activeThen && <Ionicons name={iconFor(activeThen.value)} size={16} color={colors.muted} />}
          {activeThen && activeThen.reversedName !== undefined && <Ionicons name={thenFlipped ? 'arrow-up' : 'arrow-down'} size={11} color={colors.muted} />}
          <Ionicons name="chevron-down" size={12} color={colors.muted} />
        </Pressable>
      </View>

      {/* THE DROP-DOWN MENU: a see-through layer over the screen (tap it to
          close the menu) with the menu on it, under the button. One row per
          way to sort, a check mark on the one in use. */}
      <Modal visible={menu !== null} transparent animationType="none" onRequestClose={() => setMenu(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenu(null)} accessibilityLabel="Close the sort menu" />
        {menu && (
          <View
            accessibilityRole="menu"
            style={[styles.menu, { top: menu.top, right: menu.right, backgroundColor: colors.surface, borderColor: colors.border, boxShadow: colors.shadow }]}
          >
            {/* A tall menu (with the "then by" part) scrolls instead of running off the screen */}
            <ScrollView style={{ maxHeight: Math.max(200, windowHeight - menu.top - 16) }} showsVerticalScrollIndicator={false}>
              {thenOptions && <Text style={[styles.section, { color: colors.muted }]}>Sort by</Text>}
              {options.map((option, index) => {
                const picked = option.value === sort;
                const reversible = option.reversedName !== undefined;
                // The name the way round it's in now (for the sort in use)
                const name = picked && flipped ? option.reversedName ?? option.name : option.name;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: picked }}
                    accessibilityLabel={name}
                    accessibilityHint={picked && reversible ? 'Tap again to reverse the order' : undefined}
                    onPress={() => { onChoose(option.value); setMenu(null); }}
                    style={({ pressed }) => [
                      styles.option,
                      (index > 0 || thenOptions) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                      pressed && { backgroundColor: colors.surfaceHover },
                    ]}
                  >
                    <Ionicons name={iconFor(option.value)} size={18} color={picked ? colors.accent : colors.muted} />
                    <View style={styles.optionName}>
                      <Text style={[styles.optionText, { color: colors.text }, picked && styles.labelOn]}>{name}</Text>
                      {picked && reversible && <Text style={[styles.optionHint, { color: colors.muted }]}>Tap again to reverse</Text>}
                    </View>
                    {picked && <Ionicons name="checkmark" size={18} color={colors.accent} />}
                  </Pressable>
                );
              })}
              {/* THEN BY: puts cards in order when the sort above can't tell them apart */}
              {thenOptions && onChooseThen && (
                <>
                  <View style={[styles.gap, { backgroundColor: colors.bg, borderTopColor: colors.border }]} />
                  <View>
                    <Text style={[styles.section, { color: colors.muted }]}>Then by</Text>
                    <Text style={[styles.sectionNote, { color: colors.muted }]}>Decides the order inside each group</Text>
                  </View>
                  {[{ value: 'none', name: 'Nothing extra (A to Z)', short: '' } as SortChoice, ...thenList].map((option) => {
                    const picked = option.value === (activeThen ? then : 'none');
                    const reversible = option.reversedName !== undefined;
                    const name = picked && thenFlipped ? option.reversedName ?? option.name : option.name;
                    return (
                      <Pressable
                        key={option.value}
                        accessibilityRole="menuitem"
                        accessibilityState={{ selected: picked }}
                        accessibilityLabel={`Then by: ${name}`}
                        accessibilityHint={picked && reversible ? 'Tap again to reverse the order' : undefined}
                        onPress={() => { onChooseThen(option.value); setMenu(null); }}
                        style={({ pressed }) => [styles.option, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed && { backgroundColor: colors.surfaceHover }]}
                      >
                        <Ionicons name={option.value === 'none' ? 'remove' : iconFor(option.value)} size={18} color={picked ? colors.accent : colors.muted} />
                        <View style={styles.optionName}>
                          <Text style={[styles.optionText, { color: colors.text }, picked && styles.labelOn]}>{name}</Text>
                          {picked && reversible && <Text style={[styles.optionHint, { color: colors.muted }]}>Tap again to reverse</Text>}
                        </View>
                        {picked && <Ionicons name="checkmark" size={18} color={colors.accent} />}
                      </Pressable>
                    );
                  })}
                </>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>
    </>
  );
}

// The look: a small rounded button; the menu floats over everything
const styles = StyleSheet.create({
  button: { height: 30, paddingHorizontal: 8, borderRadius: ROUND.small, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3 },
  labelOn: { fontWeight: '800' },
  pressed: { opacity: 0.6 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  menu: { position: 'absolute', minWidth: 220, borderWidth: 1, borderRadius: RADIUS, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  optionName: { flex: 1, flexShrink: 1 },
  optionText: { fontSize: FONT.body },
  optionHint: { fontSize: FONT.caption, marginTop: 1 },
  section: { fontSize: FONT.caption, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  sectionNote: { fontSize: FONT.caption, paddingHorizontal: 14, paddingBottom: 4, marginTop: -2 },
  gap: { height: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
