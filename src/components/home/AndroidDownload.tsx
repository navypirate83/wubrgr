/* =====================================================================
   THE HOME SCREEN'S ANDROID DOWNLOAD LINE
   It sits just above "Latest changes", and what it shows depends on where
   you are:
   - the website: a link to download the Android app
   - the website on an iPhone or iPad: nothing (they can't install it)
   - the Android app: nothing, unless the website has a newer build, and
     then "A newer version is ready"
   See lib/androidBuild.ts for how a newer build is noticed.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { ANDROID_APK_URL, fetchLatestBuild, isNewer, type LatestBuild } from '@/lib/androidBuild';
import { RADIUS, SPACE } from '@/theme/colors';

// Is this an iPhone or iPad browser? (Newer iPads call themselves a Mac, but have a touch screen)
function onAppleMobile(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export default function AndroidDownload() {
  const colors = useColors();
  const [latest, setLatest] = useState<LatestBuild | null>(null);

  // Ask again each time Home comes into view. The website asks itself (so it works while testing).
  useFocusEffect(useCallback(() => {
    void fetchLatestBuild(Platform.OS === 'web' ? `${window.location.origin}/` : undefined).then(setLatest);
  }, []));

  // iPhones and iPads can't use an Android installer
  if (Platform.OS === 'ios' || onAppleMobile()) return null;
  // Inside the Android app, only speak up when there is something newer
  const inApp = Platform.OS === 'android';
  if (inApp && !isNewer(latest)) return null;

  const title = inApp ? 'A newer version is ready' : 'Download the Android app';
  const size = latest?.megabytes ? `about ${latest.megabytes} MB` : 'a large file';
  // Which version the download is (marked "dev", like everywhere else a version is shown)
  const version = latest?.version ? `Version dev ${latest.version}. ` : '';
  const detail = inApp
    ? `${version}Tap to download it (${size}), then open the file to install it over this one.`
    : `${version}Android only, ${size}. Your phone will ask you to allow the install.`;

  return (
    // One rounded row that opens the download
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={() => void Linking.openURL(ANDROID_APK_URL)}
      style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, borderColor: inApp ? colors.accent : colors.border, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name="logo-android" size={26} color={colors.accent} />
      <View style={styles.words}>
        <Text style={[styles.title, { color: colors.accent }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.muted }]}>{detail}</Text>
      </View>
      <Ionicons name="download-outline" size={22} color={colors.muted} />
    </Pressable>
  );
}

// The row's look: the same rounded box as the list of changes under it
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, borderWidth: 1, borderRadius: RADIUS, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m, marginTop: SPACE.xxl },
  words: { flex: 1, gap: 2 },
  title: { fontSize: FONT.body, fontWeight: '700' },
  detail: { fontSize: FONT.small, lineHeight: 19 },
});
