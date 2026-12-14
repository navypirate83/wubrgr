/* =====================================================================
   THE SHARE WINDOW (a binder, list or deck)
   What it shows depends on where you are:
   - not signed in: sharing needs an account, with a button to log in
   - your username is still your email: pick a username first (visitors
     see it, and your email stays private)
   - not shared yet: what visitors will and won't see, "Create QR code"
   - shared: the QR code, Copy link, Stop sharing (which asks once more)
   Nothing is shared until "Create QR code" is tapped.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import Button from '@/components/Button';
import PopupWindow from '@/components/PopupWindow';
import TextField from '@/components/TextField';
import QrCode from './QrCode';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { chooseUsername } from '@/lib/session';
import { saveQrPicture } from '@/lib/qrSave';
import { refreshShares, shareUrl, startSharing, stopSharing, tokenOf, type ShareKind } from '@/lib/shares';

export default function ShareDialog({ kind, id, name, onClose }: {
  kind: ShareKind;
  id: string;          // the thing's id on this device
  name: string;
  onClose: () => void;
}) {
  const colors = useColors();
  const { serverSignedIn, serverUser } = useAccount();
  // The link's secret part (undefined: not shared)
  const [token, setToken] = useState(() => tokenOf(kind, id));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);   // "are you sure?" before stopping
  const [wanted, setWanted] = useState('');          // the username being typed

  // Another device may have shared or un-shared it: check when the window opens
  useEffect(() => {
    void refreshShares().then(() => setToken(tokenOf(kind, id)));
  }, [kind, id]);

  // Do something that talks to the server: grey the buttons out meanwhile, and show what went wrong
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (err) {
      setProblem((err as Error).message);
    }
    setBusy(false);
  }

  const title = `Share “${name}”`;
  const words = [styles.words, { color: colors.muted }];
  const strong = { color: colors.text, fontWeight: '700' as const };
  const error = problem ? <Text style={[styles.words, { color: colors.error }]} accessibilityLiveRegion="polite">{problem}</Text> : null;

  // Sharing needs an account: the server has to have a copy to show
  if (!serverSignedIn) {
    return (
      <PopupWindow title={title} onClose={onClose}
                   buttons={[
                     { label: 'Cancel', onPress: onClose, kind: 'secondary' },
                     { label: 'Log in', onPress: () => { onClose(); router.push('/login'); } },
                   ]}>
        <Text style={words}>Sharing needs a WUBRG'r account, because the other person looks at the copy kept there. Log in or make an account first.</Text>
      </PopupWindow>
    );
  }

  // The username is still the email address: pick one before anything is shared
  if (serverUser?.username.includes('@')) {
    const save = () => void run(() => chooseUsername(wanted.trim()));
    return (
      <PopupWindow title="Pick a username first" onClose={onClose}
                   buttons={[
                     { label: 'Cancel', onPress: onClose, kind: 'secondary' },
                     { label: 'Save and continue', onPress: save, disabled: busy || wanted.trim().length < 3 },
                   ]}>
        <Text style={words}>People you share with see this name. Yours is your email address right now, which stays private.</Text>
        <TextField label="Username" value={wanted} onChangeText={setWanted} maxLength={30} autoCapitalize="none" autoCorrect={false}
                   onSubmitEditing={save} />
        <Text style={words}>3 to 30 letters, numbers, dots, dashes or underscores.</Text>
        {error}
      </PopupWindow>
    );
  }

  // Not shared yet: say what visitors get, and wait to be asked
  if (!token) {
    return (
      <PopupWindow title={title} onClose={onClose}
                   buttons={[
                     { label: 'Cancel', onPress: onClose, kind: 'secondary' },
                     { label: busy ? 'Creating…' : 'Create QR code', onPress: () => void run(async () => setToken(await startSharing(kind, id))), disabled: busy },
                   ]}>
        <Text style={words}>Anyone with the QR code or link can look at this {kind}. They can't change anything.</Text>
        <Text style={words}>They see: the cards, copies, condition, foil, today's prices and your username <Text style={strong}>{serverUser?.username}</Text>.</Text>
        <Text style={words}>They never see: your name, your email or what you paid.</Text>
        {error}
      </PopupWindow>
    );
  }

  // Stop sharing, asked once more (the old code can't be brought back)
  if (stopping) {
    return (
      <PopupWindow title="Stop sharing?" onClose={() => setStopping(false)}
                   buttons={[
                     { label: 'Cancel', onPress: () => setStopping(false), kind: 'secondary' },
                     { label: 'Stop sharing', kind: 'danger', disabled: busy, onPress: () => void run(async () => { await stopSharing(kind, id); onClose(); }) },
                   ]}>
        <Text style={words}>The QR code and link for this {kind} stop working. Sharing it again makes a new one.</Text>
        {error}
      </PopupWindow>
    );
  }

  // Shared: the code, and the link
  const url = shareUrl(token);
  return (
    <PopupWindow title={title} onClose={onClose}
                 buttons={[
                   { label: 'Stop sharing', onPress: () => setStopping(true), kind: 'secondary' },
                   { label: 'Done', onPress: onClose },
                 ]}>
      <View style={styles.code}>
        <QrCode value={url} />
      </View>
      <Text style={[words, styles.centre]}>Point a phone camera at this. It shows the {kind} as it is now.</Text>
      <Button label={copied ? 'Link copied' : 'Copy link'} icon={copied ? 'checkmark' : 'copy-outline'} kind="secondary"
              onPress={() => void run(async () => { await Clipboard.setStringAsync(url); setCopied(true); })} />
      {/* Keep the code as a picture: saved on the website, the Share menu on a phone */}
      <Button label="Save as picture" icon="image-outline" kind="secondary"
              onPress={() => void run(() => saveQrPicture(url, name))} />
      {/* The address in full, so it can be selected by hand if copying is blocked */}
      <Text style={[styles.address, { color: colors.muted }]} selectable numberOfLines={1}>{url}</Text>
      {error}
    </PopupWindow>
  );
}

// The words and the code's spacing
const styles = StyleSheet.create({
  words: { fontSize: FONT.small, lineHeight: 20 },
  centre: { textAlign: 'center' },
  code: { alignItems: 'center' },
  address: { fontSize: FONT.caption, textAlign: 'center' },
});
