/* =====================================================================
   HOME: THE WELCOME SCREEN (the first tab)
   A picture of an open binder full of cards, then a box with:
   - signed out: "Login", a "Create account" link and "Skip login, local use only"
   - signed in (or using the app locally): where the binders are kept,
     and a "Go to your binders" button. Anyone not logged in (even when
     using the app locally) still sees "Login" and "Create account".
   Then a line for downloading the Android app (see
   components/home/AndroidDownload.tsx).
   Under that, "Latest changes": what's new in each version of the app,
   newest first (see components/home/LatestChanges.tsx).
   Another screen can send a message to show here, like "You're signed
   out." (Settings does, after signing out): it comes in the address, as
   /?message=...
   Google sign-in is now a backup in Settings (Drive), not the main login.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { setLocalMode } from '@/lib/binderStorage';
import { MAX_CONTENT_WIDTH, SPACE } from '@/theme/colors';
import Button from '@/components/Button';
import LatestChanges from '@/components/home/LatestChanges';
import AndroidDownload from '@/components/home/AndroidDownload';

export default function HomeScreen() {
  const colors = useColors();
  const { signedIn, serverSignedIn, localMode } = useAccount();
  // Already signed in, or using the app locally? Then it's "welcome back"
  // (no sign-in buttons).
  const welcomeBack = serverSignedIn || signedIn || localMode;
  // Logged in to an account (a WUBRG'r login, or Google Drive). Using the
  // app locally is NOT logged in, so the Login button keeps showing then.
  const loggedIn = serverSignedIn || signedIn;

  /* ----- The message under the buttons ----- */

  // A message sent here by another screen (like "You're signed out.")
  const { message: sentMessage } = useLocalSearchParams<{ message?: string }>();
  // The message showing (sign-in problems are shown here too)
  const [message, setMessage] = useState(sentMessage ?? '');

  // When a message arrives, show it, then take it out of the address, so
  // the same message sent again later still shows
  useEffect(() => {
    if (!sentMessage) return;
    setMessage(sentMessage);
    router.setParams({ message: undefined });
  }, [sentMessage]);

  /* ----- Logging in, or skipping it ----- */

  // "Skip login, local use only": use the app without signing in, with
  // the binders saved on this device only. Binders already on this device
  // are kept (nothing but "Reset device memory" in Settings removes them).
  function skipLogin() {
    setMessage('');
    setLocalMode(true);
    router.push('/binders');
  }

  // The line under the heading: what happens to your binders
  const explanation = !welcomeBack
    ? 'Log in to keep your binders and lists in your account, so you can open them on any phone or computer. They always stay on this device too, so the app works without internet.'
    : serverSignedIn
      ? 'You\'re logged in. Your binders and lists are saved in your account and on this device, so they work without internet.'
      : localMode
      ? 'Your binders are saved on this device. Log in below any time to keep them in your account too.'
      : 'Your binders are saved on this device. Log in below to keep them in your account too.';

  return (
    // The whole screen scrolls, in case it's taller than a small phone
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        {/* The open binder full of cards. Screen readers skip it: it's
            only decoration, and the heading says what the screen is. */}
        <Image
          source={require('@/assets/images/open-binder.png')}
          style={styles.art}
          contentFit="contain"
          accessible={false}
        />

        {/* THE BOX: heading, explanation, buttons and messages */}
        <View style={styles.box}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Your Magic: the Gathering collection in one place!</Text>
          <Text style={[styles.text, { color: colors.muted }]}>{explanation}</Text>

          {/* Already signed in, or using the app locally: a button to the shelf */}
          {welcomeBack && (
            <Button label="Go to your binders" icon="arrow-forward" onPress={() => router.push('/binders')} />
          )}

          {/* Not logged in (including when using the app locally): always
              offer "Login", with "Create account" as a link below it */}
          {!loggedIn && (
            <>
              <Button
                label="Login"
                icon="log-in-outline"
                kind={welcomeBack ? 'secondary' : 'primary'}
                onPress={() => router.push('/login')}
                style={welcomeBack ? styles.skip : undefined}
              />
              <Button label="Create account" kind="plain" onPress={() => router.push({ pathname: '/login', params: { mode: 'create' } })} style={styles.skip} />
            </>
          )}

          {/* Not started yet: use the app without signing in (a plain text button) */}
          {!welcomeBack && (
            <Button label="Skip login, local use only" kind="plain" onPress={skipLogin} style={styles.skip} />
          )}

          {/* Messages (like "You're signed out." or "Sign-in was
              cancelled."), read out by screen readers when they appear */}
          {message !== '' && (
            <Text style={[styles.message, { color: colors.error }]} accessibilityLiveRegion="polite">{message}</Text>
          )}
        </View>

        {/* The Android app: a download link on the website, a "newer version" notice in the app */}
        <AndroidDownload />

        {/* LATEST CHANGES: what's new in each version of the app, newest
            first (written in lib/changes.ts) */}
        <Text style={[styles.groupTitle, { color: colors.muted }]} accessibilityRole="header">Latest changes</Text>
        <LatestChanges />
      </View>
    </ScrollView>
  );
}

// The screen's look: everything centered in one column (never wider than
// 560 points on a tablet or computer), with room around it
const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: SPACE.l, paddingBottom: SPACE.xxl },
  column: { width: '100%', maxWidth: Math.min(560, MAX_CONTENT_WIDTH), alignSelf: 'center' },
  // The picture keeps its shape (760 wide by 458 tall), as wide as the column
  art: { width: '100%', aspectRatio: 760 / 458, marginTop: SPACE.s, marginBottom: SPACE.xl },
  box: { alignItems: 'center' },
  title: { fontSize: FONT.title, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  text: { fontSize: FONT.body, lineHeight: 24, textAlign: 'center', marginBottom: SPACE.xl, maxWidth: 420 },
  skip: { marginTop: SPACE.m },
  message: { fontSize: FONT.body, textAlign: 'center', marginTop: SPACE.l },
  groupTitle: {
    fontSize: FONT.small, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5,
    marginTop: SPACE.xxl, marginBottom: SPACE.s, marginLeft: SPACE.xs,
  },
});
