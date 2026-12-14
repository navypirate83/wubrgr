/* =====================================================================
   POP-UP WINDOW
   A window that sits on top of the screen and dims everything behind
   it (like "New binder" or "Delete this binder?"). The screen draws
   this only while the window should be open.
   - Tapping the dimmed area outside, or the phone's Back button
     (Android), closes it, the same as "Cancel".
   - KeyboardAvoidingView: when a text box inside is being typed in, the
     window moves up out of the keyboard's way, so the keyboard never
     covers what you're typing (on a small phone the window scrolls too).
   The buttons along the bottom are given as a list (see PopupButton);
   each one says what it's called and what it does.
   A window with no button that closes it (Close, Cancel, Done...) gets an
   X in its upper right corner.
   ===================================================================== */

import { POPUP } from '@/theme/popup';
import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import SymbolText from '@/components/SymbolText';
import CloseX from '@/components/CloseX';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useColors } from '@/hooks/useTheme';
import Button, { type ButtonKind } from './Button';

// One button along the bottom of the window
export type PopupButton = {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;        // its look (see Button.tsx): "primary" by default
  disabled?: boolean;
};

type Props = {
  title: string;            // the window's heading
  onClose: () => void;      // called for Cancel, a tap outside, or Back
  buttons?: PopupButton[];  // the buttons along the bottom
  children?: ReactNode;     // what goes inside
};

// Button names that already mean "close this window"
const CLOSING = ['close', 'cancel', 'done', 'no', 'not now', 'dismiss'];

export default function PopupWindow({ title, onClose, buttons = [], children }: Props) {
  const colors = useColors();
  // Is there already a button that closes the window? If not, it gets the X.
  const hasClose = buttons.some((button) => button.onPress === onClose || CLOSING.includes(button.label.toLowerCase()));
  return (
    // "transparent" lets the dimmed screen show around the window;
    // onRequestClose is Android's Back button
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      {/* "padding" pushes the window up by the keyboard's height on
          iPhone; Android does that by itself ("height" helps there) */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
        {/* The dimmed area: tapping it closes the window */}
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />

        {/* The window itself (pointerEvents "box-none" lets taps beside
            the window reach the dimmed area under it) */}
        <View style={styles.center} pointerEvents="box-none">
          <View
            style={[styles.window, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: colors.shadow }]}
            // Tells screen readers (and the web's shortcut keys) that
            // only this window can be used while it's open
            accessibilityViewIsModal
            aria-modal
          >
            {/* The heading, read out first by screen readers */}
            {/* The title is drawn with symbols when it has codes like {R} in it (a binder, list, deck or Prism name) */}
            <View style={styles.titleRow}>
              <View style={styles.titleText}>
                <SymbolText inline style={[styles.title, { color: colors.text }]} accessibilityRole="header">{title}</SymbolText>
              </View>
              {!hasClose && <CloseX onPress={onClose} />}
            </View>

            {/* What goes inside, scrolling if it's taller than the screen
                ("handled" lets taps on buttons inside work while the
                keyboard is up) */}
            <ScrollView showsVerticalScrollIndicator={false} style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>

            {/* The buttons, side by side at the bottom right */}
            {buttons.length > 0 && (
              <View style={styles.buttons}>
                {buttons.map((button) => (
                  <Button key={button.label} label={button.label} onPress={button.onPress}
                          kind={button.kind ?? 'primary'} disabled={button.disabled} />
                ))}
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// The window's look: centered, with a dimmed background, rounded
// corners, and never wider than 440 points (on a tablet or computer)
const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: POPUP.dim },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  window: {
    width: '100%', maxWidth: 440, maxHeight: '90%',
    borderRadius: ROUND.large, borderWidth: 1, padding: 20, gap: 14,
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  titleText: { flex: 1, minWidth: 0 },
  title: { fontSize: FONT.heading, fontWeight: '700' },
  body: { flexGrow: 0 },
  bodyContent: { gap: 12 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 },
});
