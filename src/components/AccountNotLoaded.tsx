/* =====================================================================
   "YOUR ACCOUNT ISN'T HERE YET"
   What the Shelf, Lists and Decks pages show instead of their empty page
   while a signed-in account has never been loaded on this device:
   "Loading your account…", or "Couldn't reach your account" with a
   "Try again" button.
   ===================================================================== */

import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import Button from '@/components/Button';
import { syncQuietly } from '@/lib/serverSync';
import { RADIUS } from '@/theme/colors';

export default function AccountNotLoaded({ kind }: { kind: 'loading' | 'unreachable' }) {
  const colors = useColors();
  const failed = kind === 'unreachable';
  return (
    // A dashed box like the empty pages', with a red edge when it failed
    <View style={[styles.box, { borderColor: failed ? colors.error : colors.border }]} accessibilityLiveRegion="polite">
      <Ionicons name={failed ? 'cloud-offline-outline' : 'cloud-download-outline'} size={56} color={colors.muted} />
      <Text style={[styles.title, { color: colors.text }]}>{failed ? "Couldn't reach your account" : 'Loading your account…'}</Text>
      <Text style={[styles.text, { color: colors.muted }]}>
        {failed
          ? 'Your binders, lists and decks are safe in your account. Check your internet connection, then try again.'
          : 'Bringing your binders, lists and decks to this device. This can take a minute.'}
      </Text>
      {failed ? <Button label="Try again" icon="refresh" onPress={() => { void syncQuietly(); }} /> : null}
    </View>
  );
}

// The box and its words, centered
const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, padding: 24, borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS, marginTop: 12 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  text: { fontSize: 14, textAlign: 'center', maxWidth: 420 },
});
