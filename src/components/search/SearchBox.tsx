/* =====================================================================
   SEARCH BOX
   The box at the top of the Card Finder where you type a card's name.
   Everything you type is handed straight to the screen, which searches
   from the very first letter and fills the area under the box with card
   pictures (see CardGrid.tsx). Pressing the keyboard's Search key (Enter
   on a computer) brings the pictures back for what's in the box. Tapping
   the box while a card is open just lets you carry on typing.
   The card area under the box is passed in as "children".
   Keyboard handling: the Card Finder screen shrinks itself above the
   keyboard (KeyboardAvoidingView), so the keyboard never covers the box.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import {
  Pressable, StyleSheet, Text, View,
  type TextInput, type TextInputKeyPressEvent,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useShowKeyHints } from '@/hooks/useShortcutKeys';
import { useColors } from '@/hooks/useTheme';
import SearchField from '@/components/SearchField';
import { MAX_CONTENT_WIDTH, RADIUS, SPACE, PAGE_WIDTHS } from '@/theme/colors';

// The widest the search box and the card details get (in points, not
// counting the 16-point gaps at each side), so on a tablet or computer
// they stay a comfortable width in the middle of the screen
export const PAGE_WIDTH = PAGE_WIDTHS.reading;

type Props = {
  value: string;
  // The text was changed by the person typing (or by the "×" button)
  onChange: (text: string) => void;
  // The Search key was pressed: show the pictures for this text
  onSubmit: (text: string) => void;
  // Select all the text when the box is tapped?
  selectOnFocus: boolean;
  // Escape was pressed: the box was left (web)
  onLeave: () => void;
  hint: string;
  hintIsError: boolean;
  onShowShortcuts: () => void;
  // A handle on the text box, so the screen can put the cursor in it (the / key)
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  // The Filters button beside the box (left out when the filters sit beside the cards instead):
  // what it does, and how many filters are switched on (shown as a number on the button)
  onFilters?: () => void;
  filterCount?: number;
  // The Cards / Sets tabs, drawn between the box and everything under it
  tabs?: ReactNode;
  // The card area under the box
  children: ReactNode;
};

export default function SearchBox(props: Props) {
  const { value, onChange, onSubmit, selectOnFocus, onLeave, hint, hintIsError, onShowShortcuts, inputRef, onFilters, filterCount = 0, tabs, children } = props;
  const colors = useColors();
  // Show the shortcuts tip? (Computers only: see useShortcutKeys)
  const showKeyHints = useShowKeyHints();

  // The keyboard's Search key (Enter on a computer)
  function handleSubmit() {
    if (value.trim()) onSubmit(value.trim());
  }

  // Computer keyboards only: Escape leaves the search box, so the
  // shortcut keys work.
  function handleKeyPress(event: TextInputKeyPressEvent) {
    if (event.nativeEvent.key === 'Escape') {
      inputRef.current?.blur();
      onLeave();
    }
  }

  return (
    <View style={styles.fill}>
      {/* The box, with the X inside its right end once something is typed */}
      <View style={styles.searchField}>
        <SearchField
          ref={inputRef}
          wrapStyle={styles.fieldWrap}
          accessibilityLabel="Card name"
          placeholder="Search for a card name…"
          value={value}
          onChangeText={onChange}
          onKeyPress={handleKeyPress}
          onSubmitEditing={handleSubmit}
          // Tapping the box selects its text when it holds a card's name,
          // so typing replaces it; otherwise the cursor just goes in, so
          // you can carry on typing the search
          selectTextOnFocus={selectOnFocus}
        />
        {/* The Filters button: opens the filters pop-up; a number shows how many are on */}
        {onFilters && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
            onPress={onFilters}
            style={({ pressed }) => [
              styles.filterButton,
              { backgroundColor: filterCount > 0 ? colors.accent : colors.bg, borderColor: filterCount > 0 ? colors.accent : colors.border },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="options-outline" size={22} color={filterCount > 0 ? colors.accentText : colors.text} />
            {filterCount > 0 && <Text style={[styles.filterCount, { color: colors.accentText }]}>{filterCount}</Text>}
          </Pressable>
        )}
      </View>

      {/* The Cards / Sets tabs */}
      {tabs}

      {/* Everything under the tabs: the status line, then the card area */}
      <View style={styles.fill}>
        {/* The line under the box: a status message on the left (read out
            by screen readers when it changes), and on computers the
            shortcuts tip on the right (tapping it opens the Keyboard
            shortcuts window). With nothing to show, it's left out, so it
            doesn't leave a gap under the box. */}
        {(hint || showKeyHints) ? (
        <View style={styles.hintRow}>
          <Text
            style={[styles.hint, { color: hintIsError ? colors.error : colors.muted }]}
            accessibilityLiveRegion="polite"
          >
            {hint}
          </Text>
          {showKeyHints && (
            <Pressable accessibilityRole="button" accessibilityLabel="Keyboard shortcuts" onPress={onShowShortcuts}>
              <Text style={[styles.shortcutsTip, { color: colors.muted }]}>/ search · ? shortcuts</Text>
            </Pressable>
          )}
        </View>
        ) : null}

        {children}
      </View>
    </View>
  );
}

// The look: the app's standard search box (the same size and colors as on the Sets tab), and the status line under it
const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The box and (when there is one) the Filters button, side by side
  searchField: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: SPACE.l, paddingTop: 10, flexDirection: 'row', gap: 8 },
  fieldWrap: { flex: 1, minWidth: 0 },
  filterButton: { minWidth: 44, minHeight: 44, borderWidth: 1.5, borderRadius: RADIUS, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10 },
  filterCount: { fontSize: FONT.body, fontWeight: '700' },
  pressed: { opacity: 0.6 },
  hintRow: {
    width: '100%', maxWidth: PAGE_WIDTH + 32, alignSelf: 'center', flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 18, paddingTop: 6, paddingBottom: 2,
  },
  hint: { flex: 1, fontSize: FONT.small, minHeight: 18 },
  shortcutsTip: { fontSize: FONT.small },
});
