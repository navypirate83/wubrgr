/* =====================================================================
   SETTINGS → DEVICE MEMORY
   The one and only way to clear this device's collection: "Reset device
   memory". It asks "Are you sure?" first, then removes every binder,
   list, deck and PRISM set from THIS device. Logged in, they come back
   from your WUBRG'r account; not logged in, they are gone for good, and
   the question says so.
   (While the Google Drive backup is switched on, see lib/driveFlag.ts,
   it also signs out of Google; files in Drive are not touched.)
   Your settings (theme, page layout...) are kept.
   ===================================================================== */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { binderDirtyStamp, loadBinderList } from '@/lib/binderStorage';
import { listDirtyStamp, loadLists } from '@/lib/listStorage';
import { resetPhoneMemory } from '@/lib/driveSync';
import { clearScanList } from '@/lib/scanner/scanListStore';
import { changedSinceSync, syncQuietly } from '@/lib/serverSync';
import { DRIVE_BACKUP_ENABLED } from '@/lib/driveFlag';
import { isServerSignedIn } from '@/lib/session';
import { askYesNo, showMessage } from '@/lib/dialogs';
import { SPACE } from '@/theme/colors';
import Button from '@/components/Button';
import { SettingRow, SettingsSection } from './SettingsParts';

export default function PhoneMemorySection() {
  // "Reset device memory": ask "Are you sure?" (warning about anything
  // that would be lost), then reset and go to Home.
  async function reset() {
    const waiting =
      loadBinderList().filter((b) => binderDirtyStamp(b.id)).length +
      loadLists().filter((l) => listDirtyStamp(l.id)).length;
    // What the question says, which depends on where else the collection is kept
    const removes = 'Are you sure? This removes every binder, list, deck and PRISM set from this device, and empties the scanner\'s waiting list';
    const driveWarning =
      `${removes} and signs you out of Google.` +
      (isServerSignedIn() ? ' Your WUBRG\'r account keeps its own copy, which comes back to this device right away.' : '') +
      (waiting > 0 ? `\n\n${waiting} binder${waiting === 1 ? '' : 's'} or list${waiting === 1 ? '' : 's'} with changes not yet saved will be lost.` : '');
    const plainWarning = isServerSignedIn()
      ? `${removes}. Your WUBRG'r account keeps its own copy, which comes back to this device right away.` +
        (changedSinceSync() ? '\n\nYour latest changes have not reached your account yet. They are sent first; if that fails (no internet), the reset stops and nothing is removed.' : '')
      : `${removes}.\n\nYou are not logged in, so they are not saved anywhere else. THIS CAN'T BE UNDONE. Download anything you want to keep first.`;
    const sure = await askYesNo('Reset device memory?', DRIVE_BACKUP_ENABLED ? driveWarning : plainWarning, 'Reset', 'Cancel');
    if (!sure) return;
    try {
      // Logged in to the WUBRG'r server? First send it any changes it
      // hasn't got yet (so nothing is lost), and after the reset, bring
      // the collection straight back down from it.
      const hasAccount = isServerSignedIn();
      if (hasAccount) {
        // If that send fails (no internet, or the account refuses), or
        // something is still waiting after it, STOP: resetting now would
        // throw away changes your account never received.
        const problem = await syncQuietly();
        if (problem || changedSinceSync()) {
          showMessage(
            'Reset stopped',
            'Your latest changes could not be sent to your account (is the internet working?), so nothing was removed. Try again when you are online.' +
              (problem ? `\n\n${problem}` : ''),
          );
          return;
        }
      }
      await resetPhoneMemory();
      // The scanner's waiting list (cards scanned but not yet put in a
      // binder) lives only on this device, so it is emptied too
      clearScanList();
      if (hasAccount) await syncQuietly();
      router.navigate({
        pathname: '/',
        params: {
          message: hasAccount
            ? 'Device memory reset. Your collection came back from your account.'
            : DRIVE_BACKUP_ENABLED
              ? 'Device memory reset. Sign in with Google to bring your collection back.'
              : 'Device memory reset.',
        },
      });
    } catch (err) {
      showMessage('Couldn\'t reset', (err as Error).message);
    }
  }

  return (
    <SettingsSection title="Device memory">
      <SettingRow
        name="Reset device memory"
        description={DRIVE_BACKUP_ENABLED
          ? 'Your binders and lists are kept on this device for good, even when your Google sign-in runs out. This is the only way to clear them.'
          : 'Your binders, lists, decks and PRISM sets are kept on this device until you clear them here.'}
      />
      <View style={styles.buttons}>
        <Button label="Reset device memory" kind="secondary" icon="trash-outline" onPress={reset} />
      </View>
    </SettingsSection>
  );
}

// The button: with room around it
const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.m, padding: SPACE.m },
});
