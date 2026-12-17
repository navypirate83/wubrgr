/* =====================================================================
   SETTINGS > CHAT ASSISTANTS
   Letting a chat assistant (like Claude) look things up in your collection,
   and (only if you switch it on) change your decks. This group shows:
   - the address to give the chat app, with a Copy button
   - the chat apps you have allowed, each with a Disconnect button (which
     works at once)
   - a button that opens the Help pages about it
   - DECK EDITING: the master switch (off until you turn it on; an app that
     is already connected doesn't need to connect again), "Let it make new
     decks", and every deck with its own switch. A chat assistant can change
     a deck only while BOTH the master switch and that deck's switch are on.
     Only this app can flip them (see lib/chatAccess.ts).
   The yes/no screen itself is src/app/connect.tsx; the server's part is
   server/routes/oauth.js and server/routes/mcp.js. It needs a WUBRG'r
   account, so it only shows when you are logged in.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import Button from '@/components/Button';
import AppSwitch from '@/components/AppSwitch';
import { SettingBlock, SettingRow, SettingsSection, SwitchRow } from '@/components/settings/SettingsParts';
import { useChatAccess } from '@/hooks/useChatAccess';
import { setChatDeck, setChatSwitches, type ChatDeck } from '@/lib/chatAccess';
import { useColors } from '@/hooks/useTheme';
import { API_URL, apiRequest } from '@/lib/api';
import { askYesNo } from '@/lib/dialogs';
import { SPACE } from '@/theme/colors';

// The address a chat app is given: the chat door on the server
const DOOR = `${API_URL}/mcp`;

// One allowed chat app, as the server lists them
type Connection = { id: string; name: string; since: string };

// "Dec 17, 2026"
const dayText = (value: string) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function ChatAssistantsSection() {
  const colors = useColors();
  // The allowed chat apps (null until the server answers), a problem to show, and "the address was copied"
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);

  // The deck editing switches, as the server last gave them (null until it answers)
  const access = useChatAccess();

  // Flip a switch, showing the problem if the server couldn't be reached
  async function flip(change: () => Promise<unknown>) {
    try {
      await change();
      setProblem('');
    } catch {
      setProblem("Couldn't save that just now. Please try again.");
    }
  }
  // What a deck's row says under its name
  const deckNote = (deck: ChatDeck) => [deck.editable ? 'A chat assistant can change it' : 'Look only', deck.madeByChat ? 'made in chat' : ''].filter(Boolean).join(' · ');

  // Ask the server which chat apps are allowed
  const load = useCallback(() => {
    apiRequest<Connection[]>('/oauth/connections')
      .then((found) => { setConnections(Array.isArray(found) ? found : []); setProblem(''); })
      .catch(() => setProblem("Couldn't get your connected apps just now."));
  }, []);
  // Each time Settings is come to (so a new connection shows up)
  useFocusEffect(useCallback(() => { setCopied(false); load(); }, [load]));

  async function copy() {
    await Clipboard.setStringAsync(DOOR);
    setCopied(true);
  }

  // Cut one chat app off, after checking
  async function disconnect(one: Connection) {
    if (!(await askYesNo('Disconnect?', `${one.name} will no longer be able to look at your collection.`, 'Disconnect', 'Keep'))) return;
    try {
      await apiRequest(`/oauth/connections/${encodeURIComponent(one.id)}`, { method: 'DELETE' });
    } catch {
      setProblem("Couldn't disconnect just now. Please try again.");
      return;
    }
    load();
  }

  return (
    <SettingsSection title="Chat Assistants">
      <SettingBlock name="Connect a chat assistant" description="Let Claude look things up in your collection. It can only read, unless you switch on Deck editing below.">
        <Text style={[styles.small, { color: colors.muted }]}>Address to give your chat app:</Text>
        <Text style={[styles.address, { color: colors.text, borderColor: colors.border }]} selectable>{DOOR}</Text>
        <View style={styles.buttons}>
          <Button label={copied ? 'Copied' : 'Copy'} icon={copied ? 'checkmark' : 'copy-outline'} size="compact" kind="secondary" onPress={copy} accessibilityLabel="Copy the address" />
          <Button label="How to use it" icon="help-circle-outline" size="compact" kind="secondary" onPress={() => router.push('/help?topic=chat')} />
        </View>
      </SettingBlock>
      {connections?.map((one) => (
        <SettingRow key={one.id} name={one.name} description={`Connected ${dayText(one.since)}`}>
          <Button label="Disconnect" size="compact" kind="secondary" onPress={() => disconnect(one)} accessibilityLabel={`Disconnect ${one.name}`} />
        </SettingRow>
      ))}
      {connections?.length === 0 && <SettingRow name="No chat apps connected yet" />}
      {/* Deck editing: the master switch, then (while it is on) new decks and each deck's own switch */}
      {access && (
        <SwitchRow
          name="Deck editing"
          description="Let a chat assistant change the cards, commander and bracket of the decks you switch on below. It can never delete or rename a deck, and a card it takes out moves to the maybe board. Off stops all editing at once."
          value={access.deckEditing}
          onChange={(on) => { void flip(() => setChatSwitches({ deckEditing: on })); }}
        />
      )}
      {access?.deckEditing && (
        <SwitchRow
          name="Let it make new decks"
          description="You pick the name in the chat. A deck made there starts switched on; switch it off here or in the deck."
          value={access.newDecks}
          onChange={(on) => { void flip(() => setChatSwitches({ newDecks: on })); }}
        />
      )}
      {access?.deckEditing && access.decks.map((deck) => (
        <SettingRow key={deck.id} name={deck.name} description={deckNote(deck)}>
          <AppSwitch
            value={deck.editable}
            onValueChange={(on) => { void flip(() => setChatDeck(deck.id, { editable: on })); }}
            accessibilityLabel={`Let chat assistants change ${deck.name}`}
          />
        </SettingRow>
      ))}
      {access?.deckEditing && access.decks.length === 0 && <SettingRow name="No decks in your account yet" />}
      {problem !== '' && <Text style={[styles.problem, { color: colors.danger }]} accessibilityRole="alert">{problem}</Text>}
    </SettingsSection>
  );
}

// The look: the address in its own outlined strip, the two buttons side by side
const styles = StyleSheet.create({
  small: { fontSize: FONT.small },
  address: { fontSize: FONT.small, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: SPACE.s, marginTop: SPACE.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s, marginTop: SPACE.m },
  problem: { fontSize: FONT.small, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
});
