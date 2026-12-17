/* =====================================================================
   SETTINGS > CHAT ASSISTANTS
   Letting a chat assistant (like Claude) look things up in your collection.
   It can only read. This group shows:
   - the address to give the chat app, with a Copy button
   - the chat apps you have allowed, each with a Disconnect button (which
     works at once)
   - a button that opens the Help pages about it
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
import { SettingBlock, SettingRow, SettingsSection } from '@/components/settings/SettingsParts';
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
      <SettingBlock name="Connect a chat assistant" description="Let Claude look things up in your collection. It can only read: it can't change anything.">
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
