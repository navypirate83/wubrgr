/* =====================================================================
   THE VIEW SWITCH (inside an opened binder or card list)
   A row of small buttons under the search bar: List and Grid, each shown
   as a picture, not words: a list icon and a grid icon (the chosen one is
   filled in orange; screen readers still hear "List view" and "Grid view").
   A set's page in the Card Finder adds a third, the
   gray-out grid (a checklist icon): a grid with the cards you don't own grayed out.
   Between them and the Sort side can come a few small tool buttons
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
   The view and sort chosen are remembered and saved with your settings
   (see lib/binderView.ts).
   The Card Finder's search results use this too, with no Sort button (give no "sort"): just List
   and Grid, and the zoom.
   ===================================================================== */

import Stepper from '@/components/Stepper';
import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { acrossRange, cardsAcross, chooseBinderSort, onCardsAcrossChange, setBinderViewMode, zoomBinderGrid } from '@/lib/binderView';
import { BINDER_SORTS, THEN_SORTS, type BinderSort, type SortOption, type ThenSort } from '@/lib/binderSort';
import SortButton from './SortButton';
import type { BinderViewMode, ViewMode } from '@/lib/binderViewTypes';

// The views, in the order they show: each one's name (for screen readers) and its picture (an Ionicons icon)
const VIEWS: { mode: ViewMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mode: 'list', label: 'List', icon: 'list' },
  { mode: 'grid', label: 'Grid', icon: 'grid-outline' },
  { mode: 'checklist', label: 'Grid with unowned cards grayed out', icon: 'checkbox-outline' },
];

type Props = {
  mode: ViewMode;
  // The sort in use and which way round it is. Leave them out for a page with no Sort button (the Card
  // Finder's search results, which come in the order the search gives them)
  sort?: BinderSort;
  reversed?: boolean;      // the sort is the other way round
  onSort?: (sort: BinderSort) => void;   // a sort was picked (binders by default; lists and decks give their own)
  // Which views to offer (List and Grid unless the screen says otherwise), and what to do when one is picked
  // (a binder and a card list each remember their own choice)
  modes?: ViewMode[];
  // (written as a method so a screen whose handler only knows the binder views can still be given here)
  onView?(mode: ViewMode): void;
  // Small tool buttons to show right after the view buttons (see ToolButton)
  extras?: ReactNode;
  // Something to sit just left of the Sort button (the shared page's price store box)
  beforeSort?: ReactNode;
  // The sorts the menu lists (all of them unless the screen gives fewer: the Card Finder's set page has no "Newest added")
  sorts?: SortOption[];
  // The "then by" sort (binders, card lists and decks): the one in use and what to do when one is picked.
  // Leave both out for a Sort menu without that part.
  then?: { sort: ThenSort; reversed: boolean };
  onThen?: (sort: ThenSort) => void;
  // The "then by" sorts the menu lists (all of them unless the screen gives fewer: the Card Finder's set page has no "Newest added", "Set" or "Price change")
  thenSorts?: SortOption[];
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

export default function ViewSwitch({ mode, sort, reversed = false, onSort = chooseBinderSort, modes, onView = (picked) => { if (picked !== 'checklist') setBinderViewMode(picked); }, extras, beforeSort, sorts = BINDER_SORTS, then, onThen, thenSorts = THEN_SORTS }: Props) {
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
              <Ionicons name={view.icon} size={19} color={on ? colors.accentText : colors.muted} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tools}>{extras}</View>
      </View>

      {/* List and Grid: (Grid on the website: zoom out and in, then) Sort,
          with its menu dropping down */}
      <View style={styles.right}>
        {(mode === 'grid' || mode === 'checklist') && Platform.OS === 'web' && (
          <View style={styles.zoom} accessibilityRole="toolbar" accessibilityLabel="Zoom the cards">
            <Stepper
              lessLabel="Zoom out" moreLabel="Zoom in" compact
              lessDisabled={across >= most} moreDisabled={across <= fewest}
              onLess={() => zoomBinderGrid(-1)} onMore={() => zoomBinderGrid(1)}
            />
          </View>
        )}
        {beforeSort}
        {sort !== undefined && <SortButton sort={sort} reversed={reversed} options={sorts} onChoose={(value) => onSort(value as BinderSort)}
          {...(then && onThen ? { thenOptions: thenSorts, then: then.sort, thenReversed: then.reversed, onChooseThen: (value: string) => onThen(value as ThenSort) } : {})} />}
      </View>
    </View>
  );
}

// The look: the view buttons in a row on the left, the Sort button
// pushed to the right; the menu floats over everything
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
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoom: { flexDirection: 'row', gap: 4 },
  zoomButton: { width: 30, paddingHorizontal: 0 },
  button: { height: 30, paddingHorizontal: 12, borderRadius: ROUND.small, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  sort: { paddingHorizontal: 10 },
  label: { fontSize: FONT.small, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  faded: { opacity: 0.4 },
});
