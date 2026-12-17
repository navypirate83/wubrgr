/* =====================================================================
   LET A CHAT ASSISTANT READ YOUR COLLECTION (/connect)
   The yes/no page. A chat assistant (like Claude) sends you here when you
   ask it to connect to WUBRG'r. It says who is asking, what they can and can't
   do, and has two buttons: Allow and Cancel. Either way you are sent back to
   the chat assistant (the server decides where, and only to an address the
   assistant gave when it introduced itself).
   - The address carries the facts of the request (client_id, redirect_uri, state,
     code_challenge, resource); they are passed to the server, which checks them
     again. Nothing here decides anything about safety.
   - Signed out: it asks you to log in first, then brings you back here (the login
     page is told to come back with "next").
   - This is the website's page. (The chat assistant runs in a browser, so the
     phone app doesn't need to show it.)
   It stands on its own (no tabs or side menu), with the app's name on top.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AppTitle from '@/components/AppTitle';
import Button from '@/components/Button';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { apiRequest } from '@/lib/api';
import { getServerUser } from '@/lib/session';
import { PAGE_WIDTHS, RADIUS, SPACE } from '@/theme/colors';

// The facts of the request, as the address carries them
type Asked = { client_id?: string; redirect_uri?: string; state?: string; code_challenge?: string; resource?: string };
// What the server says about who is asking
type Info = { clientName: string; returnTo: string };

// The facts as one piece of an address ("?client_id=...&..."), leaving out any that are missing
function queryOf(asked: Asked): string {
  const parts = Object.entries(asked).filter(([, value]) => typeof value === 'string' && value !== '');
  return new URLSearchParams(parts as [string, string][]).toString();
}

export default function ConnectScreen() {
  const colors = useColors();
  const asked = useLocalSearchParams<Asked>();
  const { serverSignedIn } = useAccount();

  // Who is asking (null until the server answers), a problem to show, and whether we are waiting on the server
  const [info, setInfo] = useState<Info | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  // Once signed in, ask the server who is asking (it also checks that the request makes sense)
  useEffect(() => {
    if (!serverSignedIn) return;
    let current = true;
    apiRequest<Info>(`/oauth/consent?${queryOf(asked)}`)
      .then((reply) => { if (current) setInfo(reply); })
      .catch(() => { if (current) setProblem('This request is not valid. Go back to your chat assistant and try connecting again.'); });
    return () => { current = false; };
    // The facts only change if the address does
  }, [serverSignedIn, asked.client_id, asked.redirect_uri, asked.state, asked.code_challenge, asked.resource]);

  // Send the answer, then go back to the chat assistant at the address the server gives
  async function answer(approve: boolean) {
    setBusy(true);
    setProblem('');
    try {
      const reply = await apiRequest<{ redirect: string }>('/oauth/consent', { method: 'POST', body: { ...asked, approve } });
      if (Platform.OS === 'web') window.location.assign(reply.redirect);
      else await Linking.openURL(reply.redirect);
    } catch {
      setProblem('That did not work. Please try again, or go back to your chat assistant and start again.');
      setBusy(false);
    }
  }

  // Signed out: log in first, and the login page brings you back here
  function logInFirst() {
    router.navigate({ pathname: '/login', params: { next: `/connect?${queryOf(asked)}` } });
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <View style={styles.title}><AppTitle size={28} /></View>

        {/* The address is missing what it needs: nothing to ask about */}
        {(!asked.client_id || !asked.redirect_uri) && (
          <Text style={[styles.text, { color: colors.text }]}>
            This page is opened by a chat assistant when you ask it to connect. Start from your chat assistant instead.
          </Text>
        )}

        {/* Signed out */}
        {asked.client_id && asked.redirect_uri && !serverSignedIn && (
          <>
            <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">Log in to continue</Text>
            <Text style={[styles.text, { color: colors.muted }]}>A chat assistant wants to read your collection. Log in to your WUBRG'r account first.</Text>
            <Button label="Log in" icon="log-in-outline" onPress={logInFirst} />
          </>
        )}

        {/* Signed in: who is asking, and the two buttons */}
        {asked.client_id && asked.redirect_uri && serverSignedIn && (
          <>
            {!info && !problem && <ActivityIndicator color={colors.accent} />}
            {info && (
              <>
                <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
                  {info.clientName} wants to read your collection
                </Text>
                <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.label, { color: colors.accent }]}>It can</Text>
                  <Text style={[styles.text, { color: colors.text }]}>• See your binders, lists and decks</Text>
                  <Text style={[styles.text, { color: colors.text }]}>• Look up prices and run deck checks</Text>
                  <Text style={[styles.label, { color: colors.danger, marginTop: SPACE.m }]}>It can't</Text>
                  <Text style={[styles.text, { color: colors.text }]}>• Delete anything, or change your binders or lists</Text>
                  <Text style={[styles.text, { color: colors.text }]}>• See your password or anyone else's cards</Text>
                  <Text style={[styles.label, { color: colors.muted, marginTop: SPACE.m }]}>Only if you switch it on</Text>
                  <Text style={[styles.text, { color: colors.text }]}>• Change the cards, commander and bracket of decks you choose, and make new decks</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>Deck editing is off until you turn it on in Settings, Chat Assistants, and each deck has its own switch.</Text>
                </View>
                <Text style={[styles.small, { color: colors.muted }]}>
                  Signed in as {getServerUser()?.name ?? 'you'}. After you choose, you go back to {info.returnTo}. You can disconnect any time in Settings.
                </Text>
                <View style={styles.buttons}>
                  <Button label="Allow" icon="checkmark" disabled={busy} onPress={() => answer(true)} />
                  <Button label="Cancel" kind="secondary" disabled={busy} onPress={() => answer(false)} />
                </View>
              </>
            )}
          </>
        )}

        {problem !== '' && <Text style={[styles.text, { color: colors.danger }]} accessibilityRole="alert">{problem}</Text>}
      </View>
    </ScrollView>
  );
}

// The look: one centered column, no wider than the narrow page width
const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: SPACE.l, paddingBottom: SPACE.xxl },
  column: { width: '100%', maxWidth: PAGE_WIDTHS.narrow, alignSelf: 'center', gap: SPACE.m },
  title: { alignItems: 'center', paddingVertical: SPACE.l },
  heading: { fontSize: FONT.heading, fontWeight: '700' },
  text: { fontSize: FONT.body },
  small: { fontSize: FONT.small },
  label: { fontSize: FONT.small, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  panel: { borderWidth: 1, borderRadius: RADIUS, padding: SPACE.l, gap: SPACE.xs },
  buttons: { gap: SPACE.s },
});
