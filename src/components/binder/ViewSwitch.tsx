/* =====================================================================
   THE VIEW SWITCH (inside an opened binder or card list)
   A row of small buttons under the search bar: List, Grid and Binder, each
   shown as a picture, not words: a list icon, a grid icon and the app's own
   open-binder drawing (the chosen one is filled in orange; screen readers
   still hear "List view", "Grid view" and "Binder view"). An opened card
   list has no pockets, so it's given just List and Grid. A set's page in the Card Finder adds a fourth, the
   gray-out grid (a checklist icon): a grid with the cards you don't own grayed out.
   Between them and the Sort / Clean-up side can come a few small tool buttons
   the screen hands in ("extras": the binder's import and download
   buttons, the list's download button): see ToolButton below. They sit in
   the middle of the free space, and move closer to the other buttons as the
   window gets narrower.
   (the one you're on is filled in orange), and one more button at the
   right that depends on the view:
   - List and Grid: a Sort button (see SortButton.tsx) that shows the sort in
     use and drops a menu down from itself listing every way to sort (see
     lib/binderSort.ts). Tapping an option sorts that way and closes the
     menu; tapping the one already in use reverses it (price highest
     first, then lowest first), except Color and Type, which have no
     reverse. Binders, card lists and decks each remember their own sort,
     so the screen says which one to change ("onSort").
   - Grid, on the website only: two small zoom buttons (− and +) before
     Sort, to make the card pictures smaller or bigger (the zoom is kept
     on this device: see lib/binderView.ts).
   - Binder: a Clean-up button with a menu (see CleanUpMenu.tsx): "Just close
     the gaps" moves every card forward to fill the empty pockets, and the
     rest do that and also arrange the cards by name, price, color... (the
     binder screen does the moving, and offers an Undo).
   The view and sort chosen are remembered and saved with your settings
   (see lib/binderView.ts).
   ===================================================================== */

import { useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useColors } from '@/hooks/useTheme';
import { acrossRange, cardsAcross, chooseBinderSort, onCardsAcrossChange, setBinderViewMode, zoomBinderGrid } from '@/lib/binderView';
import { BINDER_SORTS, type BinderSort, type SortOption } from '@/lib/binderSort';
import CleanUpMenu, { type CleanUpChoice } from './CleanUpMenu';
import SortButton from './SortButton';
import type { BinderViewMode, ViewMode } from '@/lib/binderViewTypes';
import { RADIUS } from '@/theme/colors';

// The binder drawing used for the Binder view's button (the same one as the
// Binders button in the header)
const BINDER_PICTURE = require('../../../assets/images/binder-outline.svg') as number;

// The three views, in the order they show: each one's name (for screen
// readers) and its picture (an Ionicons icon, or null for the binder drawing)
const VIEWS: { mode: ViewMode; label: string; icon: keyof typeof Ionicons.glyphMap | null }[] = [
  { mode: 'list', label: 'List', icon: 'list' },
  { mode: 'grid', label: 'Grid', icon: 'grid-outline' },
  { mode: 'binder', label: 'Binder', icon: null },
  { mode: 'checklist', label: 'Grid with unowned cards grayed out', icon: 'checkbox-outline' },
];

type Props = {
  mode: ViewMode;
  sort: BinderSort;
  reversed: boolean;       // the sort is the other way round
  onSort?: (sort: BinderSort) => void;   // a sort was picked (binders by default; lists and decks give their own)
  // Which views to offer (a binder has all three; a card list just List and
  // Grid), and what to do when one is picked (a binder and a card list each
  // remember their own choice)
  modes?: ViewMode[];
  // (written as a method so a screen whose handler only knows the three binder views can still be given here)
  onView?(mode: ViewMode): void;
  // Clean-up (Binder view): called when something is picked from its menu, whether there are gaps to
  // close, and whether the prices have arrived (the price sorts wait for them)
  onCleanUp?: (choice: CleanUpChoice) => void;
  canCleanUp?: boolean;
  pricesReady?: boolean;
  // Small tool buttons to show right after the view buttons (see ToolButton)
  extras?: ReactNode;
  // The sorts the menu lists (all of them unless the screen gives fewer: the Card Finder's set page has no "Newest added")
  sorts?: SortOption[];
};

// One small square tool button with an icon (like download or import),
// the same size as the grid's zoom buttons
export function ToolButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles.zoomButton, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

export default function ViewSwitch({ mode, sort, reversed, onSort = chooseBinderSort, modes, onView = (picked) => { if (picked !== 'checklist') setBinderViewMode(picked); }, onCleanUp, canCleanUp = false, pricesReady = false, extras, sorts = BINDER_SORTS }: Props) {
  const colors = useColors();
  // How many cards sit across the grid now, and the most and fewest allowed
  const across = useSyncExternalStore(onCardsAcrossChange, cardsAcross, cardsAcross);
  const { min: fewest, max: most } = acrossRange();

  return (
    <View style={styles.row}>
      {/* The view buttons, then the tool buttons (import, download) centered
          in the space that's left before the Sort side */}
      <View style={styles.left}>
      {/* One small button per view: the chosen one is filled with the accent color */}
      <View style={styles.views} accessibilityRole="tablist">
        {VIEWS.filter((view) => (modes ? modes.includes(view.mode) : view.mode !== 'checklist')).map((view) => {
          const on = view.mode === mode;
          return (
            <Pressable
              key={view.mode}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={view.mode === 'checklist' ? view.label : `${view.label} view`}
              onPress={() => onView(view.mode)}
              style={({ pressed }) => [
                styles.button,
                styles.viewButton,
                { backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.border },
                pressed && styles.pressed,
              ]}
            >
              {view.icon
                ? <Ionicons name={view.icon} size={19} color={on ? colors.accentText : colors.muted} />
                : <Image source={BINDER_PICTURE} style={styles.binderPicture} contentFit="contain" tintColor={on ? colors.accentText : colors.muted} />}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tools}>{extras}</View>
      </View>

      {/* Binder view: the Clean-up button, with its menu (close the gaps, or arrange the cards) */}
      {mode === 'binder' && <CleanUpMenu canCloseGaps={canCleanUp} pricesReady={pricesReady} onPick={(choice) => onCleanUp?.(choice)} />}

      {/* List and Grid: (Grid on the website: zoom out and in, then) Sort,
          with its menu dropping down */}
      {mode !== 'binder' && (
        <View style={styles.right}>
          {(mode === 'grid' || mode === 'checklist') && Platform.OS === 'web' && (
            <View style={styles.zoom} accessibilityRole="toolbar" accessibilityLabel="Zoom the cards">
              <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" accessibilityState={{ disabled: across >= most }}
                         disabled={across >= most} onPress={() => zoomBinderGrid(-1)}
                         style={({ pressed }) => [styles.button, styles.zoomButton, { backgroundColor: colors.surface, borderColor: colors.border }, across >= most && styles.faded, pressed && styles.pressed]}>
                <Ionicons name="remove" size={18} color={colors.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" accessibilityState={{ disabled: across <= fewest }}
                         disabled={across <= fewest} onPress={() => zoomBinderGrid(1)}
                         style={({ pressed }) => [styles.button, styles.zoomButton, { backgroundColor: colors.surface, borderColor: colors.border }, across <= fewest && styles.faded, pressed && styles.pressed]}>
                <Ionicons name="add" size={18} color={colors.text} />
              </Pressable>
            </View>
          )}
        <SortButton sort={sort} reversed={reversed} options={sorts} onChoose={(value) => onSort(value as BinderSort)} />
        </View>
      )}

    </View>
  );
}

// The look: the view buttons in a row on the left, the Sort or Clean-up
// button pushed to the right; the menu floats over everything
const styles = StyleSheet.create({
  // Everything stays on ONE line. On a very narrow screen the Sort button
  // drops its word and keeps its icon (see "tight" above) so it still fits.
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  // The view buttons and, filling the rest of the space, the tool buttons
  // in the middle of it
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  tools: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  views: { flexDirection: 'row', gap: 4 },
  viewButton: { width: 34, paddingHorizontal: 0 },
  binderPicture: { width: 24, height: 20 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoom: { flexDirection: 'row', gap: 4 },
  zoomButton: { width: 30, paddingHorizontal: 0 },
  button: { height: 30, paddingHorizontal: 12, borderRadius: RADIUS - 4, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  sort: { paddingHorizontal: 10 },
  label: { fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  faded: { opacity: 0.4 },
});
