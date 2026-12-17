/* =====================================================================
   SETTINGS (the last tab)
   The app's settings, in groups, laid out like a phone's own Settings
   app (see components/settings/SettingsParts.tsx). At the very top, when
   logged in, sits the storage bar (how much of the account's room is
   used). The groups:
   - Appearance: the theme (Dark, System or Light)
   - Admin (admins only): the way in to the People page, right under Appearance
   - Accessibility (website only): a switch to allow the browser's pinch to zoom
   - Collection: the price store (whose prices the binders show), the
     price shown, group headers, and how many cards sit across the Grid:
     one number for phones (narrow windows) and one for wide screens
   - Search: which formats show in the Card Finder's Format Legality box
   - Account: who's signed in, and signing in or out
   - Device memory: "Reset device memory", the only way to clear the collection
   - About: the app's version, links, and the fan content notice
   Collection and Search only show for someone using the binders (signed
   in, or using the app locally): before that there's nowhere to save
   them. The theme can be changed by anyone (it's kept on this device).
   Each change saves straight away; the line at the top says where.
   TO ADD A SETTING: add it in lib/settings.ts first (see the steps at
   the top of that file), then add a row for it below, in the group it
   belongs to (or in a new SettingsSection).
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '@/hooks/useAccount';
import { useSettings } from '@/hooks/useSettings';
import { useColors } from '@/hooks/useTheme';
import { currentThemeChoice, onThemeChange, setThemeChoice, type ThemeChoice } from '@/lib/theme';
import { changeSettings, type Settings } from '@/lib/settings';
import { SPACE, PAGE_WIDTHS } from '@/theme/colors';
import { SettingBlock, SettingsSection, SwitchRow } from '@/components/settings/SettingsParts';
import ThemeChoicePicker from '@/components/settings/ThemeChoicePicker';
import AcrossPicker from '@/components/settings/AcrossPicker';
import StorageBar from '@/components/settings/StorageBar';
import PriceStorePicker from '@/components/settings/PriceStorePicker';
import PriceKindPicker from '@/components/settings/PriceKindPicker';
import { KIND_SETTING, pickedPrice } from '@/lib/prices';
import FormatSwitches from '@/components/settings/FormatSwitches';
import AccountSection from '@/components/settings/AccountSection';
import ChatAssistantsSection from '@/components/settings/ChatAssistantsSection';
import FullScreenSwitch from '@/components/settings/FullScreenSwitch';
import PinchZoomSwitch from '@/components/settings/PinchZoomSwitch';
import PhoneMemorySection from '@/components/settings/PhoneMemorySection';
import PicturesSection from '@/components/settings/PicturesSection';
import AboutSection from '@/components/settings/AboutSection';
import ScannerCatalogueSection from '@/components/settings/ScannerCatalogueSection';
import AdminSection from '@/components/settings/AdminSection';

export default function SettingsScreen() {
  const colors = useColors();
  const { usingBinders, signedIn, localMode, serverSignedIn, isAdmin } = useAccount();
  // The settings as they are now (redrawn when one changes)
  const settings = useSettings();
  // The theme choice as it is now. It's followed on its own, because it
  // can change without the other settings changing (before signing in).
  const themeChoice = useSyncExternalStore(onThemeChange, currentThemeChoice, currentThemeChoice);

  /* ----- Saving a change, and saying where it went ----- */

  // The line under "where settings are saved": after a change, whether
  // it worked (and red if it didn't fully)
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  // Change a setting (or several), then say where it was saved.
  async function change(changes: Partial<Settings>) {
    setStatus({ text: 'Saving…' });
    try {
      const where = await changeSettings(changes);
      setStatus({
        text: where === 'server' ? '✓ Saved to your account'
          : where === 'device' ? '✓ Saved on this device'
            : 'Saved on this device. Log in to keep your settings in your account.',
      });
    } catch (err) {
      setStatus({ text: `Saved on this device, but not to ${serverSignedIn ? 'your account' : 'anywhere else'} yet. ${(err as Error).message}`, error: true });
    }
  }

  // A new theme choice. Someone using the binders saves it with the
  // other settings; anyone else
  // just keeps it on this device.
  function changeTheme(theme: ThemeChoice) {
    if (usingBinders) {
      change({ theme });
      return;
    }
    setThemeChoice(theme);
    setStatus({ text: '✓ Saved on this device' });
  }

  // The first line at the top: where the settings are saved
  const savedWhere = serverSignedIn ? 'Your settings are saved with your account, so they follow you to other phones and computers.'
    : !usingBinders ? 'Your theme is saved on this device. Start using your binders on the Home screen to see the other settings.'
    : localMode ? 'Your settings are saved on this device.'
      : 'Your settings are saved on this device. Log in (under Account, below) to keep them in your account.';

  return (
    // The whole screen scrolls
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        {/* STORAGE: how much of the account's room the cards use (logged in only) */}
        {serverSignedIn && <StorageBar />}

        {/* Where settings are saved, then (after a change) whether it
            worked: read out by screen readers when it changes */}
        <Text style={[styles.savedWhere, { color: colors.muted }]}>{savedWhere}</Text>
        {status && (
          <Text
            style={[styles.status, { color: status.error ? colors.error : colors.text }]}
            accessibilityLiveRegion="polite"
          >
            {status.text}
          </Text>
        )}

        {/* APPEARANCE: how the app looks */}
        <SettingsSection title="Appearance">
          <SettingBlock name="Theme" description="Dark or light colors, or System to match your device's own setting.">
            <ThemeChoicePicker value={themeChoice} onChange={changeTheme} />
          </SettingBlock>
          {/* Website only: fill the screen, hiding the browser's address bar */}
          <FullScreenSwitch />
        </SettingsSection>

        {/* ADMIN: the way in to the People page (admins only). It sits right under Appearance,
            near the top, so admin work is quick to reach. */}
        {isAdmin && <AdminSection />}

        {/* ACCESSIBILITY (website only): allow the browser's pinch-to-zoom */}
        {Platform.OS === 'web' && (
          <SettingsSection title="Accessibility">
            <PinchZoomSwitch />
          </SettingsSection>
        )}

        {/* COLLECTION: the price store and price, group headers, and how many
            cards sit across a Grid (one number for narrow windows, one for wide) */}
        {usingBinders && (
          <SettingsSection title="Collection">
            <SettingBlock
              name="Price store"
              description="Which store's prices to show for your cards in the binders (and first on the Card Finder). TCGplayer and Card Kingdom are in US dollars, Cardmarket in euros."
            >
              <PriceStorePicker value={settings.priceStore} onChange={(priceStore) => change({ priceStore })} />
            </SettingBlock>
            {/* Which of that store's prices to show (each store remembers its own) */}
            <SettingBlock
              name="Price to show under cards"
              description="This price is shown under your cards, added up in totals, and used for sorting and for how much a card has changed."
            >
              <PriceKindPicker
                store={settings.priceStore}
                value={pickedPrice(settings).kind}
                onChange={(kind) => change({ [KIND_SETTING[settings.priceStore]]: kind })}
              />
            </SettingBlock>
            {/* The little bars between groups in the list and grid (A, B, C ...;
                colors; types; sets; mana values) */}
            <SwitchRow
              name="Group headers"
              description="Show a small header bar between the groups of cards in a binder's or list's List and Grid views, like the letters A, B, C when sorted by name, or the mana symbols when sorted by color. Turn off for one unbroken run of cards."
              value={settings.sortHeaders}
              onChange={(sortHeaders) => change({ sortHeaders })}
            />
            {/* The combo check in a Commander deck's Power bracket window (saved with the account like the other settings) */}
            <SwitchRow
              name="Check decks for combos"
              description="When you open a Commander deck's Power bracket window, look for two-card combos in it. A deck's card names (nothing about you) are sent to Commander Spellbook through the WUBRG'r server. Any combo found makes the deck at least Bracket 4. Needs a WUBRG'r account."
              value={settings.comboCheck}
              onChange={(comboCheck) => change({ comboCheck })}
            />
            {/* How many cards sit side by side in a Grid (pinching a grid changes the same numbers) */}
            <SettingBlock
              name="Cards across on a phone"
              description="How many cards sit side by side in the Grid view when the window is narrow (under 600 wide): a phone held upright, or the website in a narrow window. 1 to 6. Pinching a grid with two fingers changes this too."
            >
              <AcrossPicker size="phone" />
            </SettingBlock>
            <SettingBlock
              name="Cards across on a wide screen"
              description="The same, for a wider window: a computer, a tablet, or a phone held sideways. 2 to 12."
            >
              <AcrossPicker size="wide" />
            </SettingBlock>
          </SettingsSection>
        )}

        {/* SEARCH: which formats the Card Finder shows */}
        {usingBinders && (
          <FormatSwitches hidden={settings.hiddenFormats} onChange={(hiddenFormats) => change({ hiddenFormats })} />
        )}

        {/* ACCOUNT: who's signed in, and signing in or out */}
        <AccountSection />

        {/* CHAT ASSISTANTS: let Claude look things up, and who is connected (needs a WUBRG'r account) */}
        {serverSignedIn && <ChatAssistantsSection />}

        {/* CARD PICTURES: how much is saved on the phone, save all, clear (phone only) */}
        {usingBinders && <PicturesSection />}

        {/* DEVICE MEMORY: "Reset device memory", the only way to clear the
            collection kept on this device */}
        {(usingBinders || signedIn || localMode) && <PhoneMemorySection />}

        {/* ABOUT: version, links and the fan content notice */}
        <ScannerCatalogueSection />

        <AboutSection />
      </View>
    </ScrollView>
  );
}

// The screen's look: one column (never too wide on a tablet or
// computer), with room around it and at the bottom
const styles = StyleSheet.create({
  content: { padding: SPACE.l, paddingBottom: SPACE.xxl },
  column: { width: '100%', maxWidth: PAGE_WIDTHS.reading, alignSelf: 'center' },
  savedWhere: { fontSize: FONT.small, lineHeight: 20, marginHorizontal: SPACE.xs },
  status: { fontSize: FONT.small, lineHeight: 20, marginTop: SPACE.xs, marginHorizontal: SPACE.xs, fontWeight: '600' },
});
