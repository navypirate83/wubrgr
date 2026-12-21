/* =====================================================================
   SETTINGS → ADMIN
   Only drawn for accounts with the Admin right (Settings leaves it out for
   everyone else). Three rows: one opens the People page, where rights (PRISM,
   AIScan, Trainer, Admin) are given and taken away and people can be deleted; the other opens the Health
   page (how the server is doing); the third opens Chat activity (what chat assistants did on your own decks).
   ===================================================================== */

import { router } from 'expo-router';
import Button from '@/components/Button';
import { SettingRow, SettingsSection } from './SettingsParts';

export default function AdminSection() {
  return (
    <SettingsSection title="Admin">
      <SettingRow name="Manage people" description="Give or take away PRISM, AIScan, Trainer and Admin rights, or delete an account.">
        <Button label="Open" kind="secondary" onPress={() => router.push('/admin' as never)} />
      </SettingRow>
      {/* A second row: the Health page (requests, errors and speed of the server) */}
      <SettingRow name="Health" description="How the server is doing: requests, errors and speed.">
        <Button label="Open" kind="secondary" onPress={() => router.push('/health' as never)} />
      </SettingRow>
      {/* A third row: the Chat activity page (what chat assistants looked at, changed or were refused on your decks) */}
      <SettingRow name="Chat activity" description="What chat assistants looked at, changed or were refused on your own decks.">
        <Button label="Open" kind="secondary" onPress={() => router.push('/activity' as never)} />
      </SettingRow>
    </SettingsSection>
  );
}
