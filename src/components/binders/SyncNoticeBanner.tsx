/* =====================================================================
   THE "SIGNED IN, BUT SYNCING DIDN'T FINISH" BANNER (the top of The Shelf)
   Shows the sentence kept by lib/syncNotice.ts, with a "Try again" button (it
   syncs once more, and the banner goes away if that works) and a cross to
   dismiss it. Nothing is drawn when there is no notice.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { onSyncNoticeChange, setSyncNotice, syncNotice } from '@/lib/syncNotice';
import { syncQuietly } from '@/lib/serverSync';
import { useColors } from '@/hooks/useTheme';
import { RADIUS } from '@/theme/colors';

export default function SyncNoticeBanner() {
  const colors = useColors();
  const text = useSyncExternalStore(onSyncNoticeChange, syncNotice, syncNotice);
  if (!text) return null;

  // Try once more: the notice goes if it worked, and says the new reason if not
  async function tryAgain() {
    setSyncNotice(await syncQuietly());
  }

  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.error }]} accessibilityLiveRegion="polite">
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.error }]}>Signed in, but syncing didn't finish</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setSyncNotice(null)} hitSlop={8}>
          <Ionicons name="close" size={20} color={colors.muted} />
        </Pressable>
      </View>
      <Text style={[styles.text, { color: colors.text }]}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={tryAgain} style={styles.retry}>
        <Ionicons name="refresh" size={16} color={colors.accent} />
        <Text style={[styles.retryText, { color: colors.accent }]}>Try again</Text>
      </Pressable>
    </View>
  );
}

// The look: a box with a red edge, the title and cross on top, the reason, then the button
const styles = StyleSheet.create({
  box: { borderWidth: 1.5, borderRadius: RADIUS, padding: 12, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: FONT.body, fontWeight: '700' },
  text: { fontSize: FONT.small },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  retryText: { fontSize: FONT.small, fontWeight: '700' },
});
