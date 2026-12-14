/* =====================================================================
   THE STORAGE BAR (the very top of Settings)
   Shows how much of the account's room the cards use: a bar, with "3.2 MB
   of 25 MB used" and the number of cards under it. It turns red when the
   account is nearly full (over 90%). The numbers come from the server
   (GET /usage), the same ones that saves are held to, so the bar and a
   "that would take your account past 25 MB" message always agree.
   Only shown when logged in to the account (a device used on its own has no
   limit), and left out if the server can't be reached.
   The drawing part (StorageMeter) is also used at the top of an admin's pop-up
   for a person on the Admin page, with that person's numbers.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { apiRequest } from '@/lib/api';
import { useColors } from '@/hooks/useTheme';
import { RADIUS, SPACE } from '@/theme/colors';

// What the server answers (an admin looking at someone else gets just the first three)
type Usage = { bytes: number; bytesLimit: number; cards: number; cardsLimit?: number };

// Megabytes with one digit after the point ("0.1" for anything tiny, so a few cards don't read as "0")
const megabytes = (bytes: number) => (bytes === 0 ? '0' : Math.max(0.1, bytes / 1048576).toFixed(1));

// The bar for the signed-in person's own account (the top of Settings)
export default function StorageBar() {
  const [usage, setUsage] = useState<Usage | null>(null);

  // Ask each time the Settings screen is shown (cards may have been added since)
  useFocusEffect(useCallback(() => {
    let open = true;
    apiRequest<Usage>('/usage').then((reply) => { if (open) setUsage(reply); }).catch(() => { /* no bar if it can't be reached */ });
    return () => { open = false; };
  }, []));

  return <StorageMeter usage={usage} />;
}

// The box itself: given the numbers, draws the bar and the words. It is shared, so the admin's
// pop-up for a person (Admin page) shows exactly the same box as Settings does.
export function StorageMeter({ usage }: { usage: Usage | null }) {
  const colors = useColors();
  if (!usage || !(usage.bytesLimit > 0)) return null;
  const share = Math.min(1, usage.bytes / usage.bytesLimit);
  const nearlyFull = share >= 0.9;
  const fill = nearlyFull ? colors.error : colors.accent;

  return (
    <View
      style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel={`Storage: ${megabytes(usage.bytes)} of ${Math.round(usage.bytesLimit / 1048576)} megabytes used, ${usage.cards.toLocaleString()} cards${nearlyFull ? '. Nearly full.' : ''}`}
    >
      <Text style={[styles.title, { color: colors.text }]}>Storage</Text>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${Math.max(share * 100, usage.bytes > 0 ? 1 : 0)}%`, backgroundColor: fill }]} />
      </View>
      <Text style={[styles.text, { color: nearlyFull ? colors.error : colors.muted }]}>
        {megabytes(usage.bytes)} MB of {Math.round(usage.bytesLimit / 1048576)} MB used · {usage.cards.toLocaleString()} {usage.cards === 1 ? 'card' : 'cards'}
        {nearlyFull ? '. Nearly full: remove some cards before adding more.' : ''}
      </Text>
    </View>
  );
}

// The look: a rounded box, the bar, then the words
const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: RADIUS, padding: SPACE.m, gap: 8 },
  title: { fontSize: FONT.body, fontWeight: '700' },
  track: { height: 10, borderRadius: ROUND.tiny, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: ROUND.tiny },
  text: { fontSize: FONT.small },
});
