/* =====================================================================
   SETTINGS → ABOUT
   The app's version, where its card information comes from (Scryfall),
   a link to the website (and, on the website only, a link to download
   the Android app, with the date of its latest build under it), the server's status, and the notice Wizards of the
   Coast asks fan projects like this one to show (their "Fan Content
   Policy").
   Server status: on the website, UptimeRobot's live badge sits at the
   right end of its row (green when the server is up), and tapping it opens
   the status page. The phone app can't draw web tags like that, so there
   the row is a link to the same status page, like the others.
   Links open in the phone's web browser (or a new browser tab).
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { createElement, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { APP_VERSION } from '@/lib/changes';
import { ANDROID_BUILD_DATE } from '@/lib/androidBuild';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { SPACE } from '@/theme/colors';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { clearCrashReport, clearedId, readCrashReport, type CrashReportInfo } from '@/lib/crashReport';
import { shouldList } from '@/lib/crashReportCore';
import FeedbackDialog from '@/components/FeedbackDialog';
import { SettingRow, SettingsSection } from './SettingsParts';

// The web addresses linked to
const WEBSITE_URL = SITE_URL;
const SCRYFALL_URL = 'https://scryfall.com/';
const FAN_POLICY_URL = 'https://company.wizards.com/en/legal/fancontentpolicy';
// The Google Drive folder holding the Android app file, shared with anyone
// who has the link (shown on the website only). It's a folder, not one
// file, so a newer version put in it is found without changing this link.
const ANDROID_APP_URL = 'https://drive.google.com/drive/folders/1UVEg-bix-rpSoCbjCq6uOToQi9vmVUDl?usp=sharing';

// The date of the latest Android build (from lib/androidBuild.ts) is shown under the
// download link, as a date in the viewer's own time zone.
const androidBuildDay = new Date(ANDROID_BUILD_DATE).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

// The server's status page, and the small live badge picture UptimeRobot
// makes for it (it says "up", "down" and so on; 24 tall, as wide as its
// words need)
const STATUS_PAGE_URL = 'https://stats.uptimerobot.com/WQDbcwUml0';
const STATUS_BADGE_IMAGE_URL = 'https://badge.uptimerobot.com/psp/5156fb071badab132d286123bc8f3037.svg?theme=dark&style=logo';
const STATUS_BADGE_HEIGHT = 24;

// The app's version number, like "1.0.0": the newest entry in the list of changes
// (lib/changes.ts), so it always matches the Home screen's "Latest changes"
const VERSION = APP_VERSION;

/* ----- A row that opens a web page ----- */

// Its name and a line under it on the left (the line is optional), an
// "opens elsewhere" arrow on the right. It darkens a little while pressed.
function LinkRow({ name, description, url }: { name: string; description?: string; url: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens in your web browser"
      onPress={() => { Linking.openURL(url).catch(() => { /* no browser to open it in */ }); }}
      style={({ pressed }) => [styles.linkRow, pressed && { backgroundColor: colors.surfaceHover }]}
    >
      <View style={styles.linkText}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        {description ? <Text style={[styles.description, { color: colors.muted }]}>{description}</Text> : null}
      </View>
      <Ionicons name="open-outline" size={20} color={colors.muted} />
    </Pressable>
  );
}

/* ----- Send feedback ----- */

// A row that opens the "Send feedback" window (components/FeedbackDialog.tsx): the person types what they think and
// it is emailed to the owner, without showing where it goes
function FeedbackRow() {
  const colors = useColors();
  // Is the window open?
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.linkRow, pressed && { backgroundColor: colors.surfaceHover }]}
      >
        <View style={styles.linkText}>
          <Text style={[styles.name, { color: colors.text }]}>Send feedback</Text>
          <Text style={[styles.description, { color: colors.muted }]}>Tell the developer what you think</Text>
        </View>
        <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.muted} />
      </Pressable>
      {open && <FeedbackDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/* ----- The server's status (website only) ----- */

// "Server status" with the live badge at the right end of the row, lined
// up with the other rows' link arrows. If the row is too narrow for both,
// the badge drops under the name instead of squeezing it. The badge is a
// picture (so it takes the width its words need, and its right edge is the
// row's right edge) inside a link to the status page. It's drawn with
// plain web tags, so this row is for the website only: see the top of
// this file.
function ServerStatusRow() {
  const colors = useColors();
  return (
    <View style={styles.statusRow}>
      <View style={styles.statusText}>
        <Text style={[styles.name, { color: colors.text }]}>Server status</Text>
        <Text style={[styles.description, { color: colors.muted }]}>api.navypirate83.com</Text>
      </View>
      {createElement('a', {
        href: STATUS_PAGE_URL,
        target: '_blank',
        rel: 'noopener',
        // A link that is just the picture (no extra space around it)
        style: { display: 'block', lineHeight: 0, flexShrink: 0 },
      }, createElement('img', {
        src: STATUS_BADGE_IMAGE_URL,
        alt: 'Server status: api.navypirate83.com',
        height: STATUS_BADGE_HEIGHT,
        style: { display: 'block', height: STATUS_BADGE_HEIGHT },
      }))}
    </View>
  );
}

/* ----- The last crash report (Android only, and only when there is one) ----- */

// (Its parent decides whether to show it at all.) Shown when the phone's record says the app closed by itself and the report has not been cleared. "Copy" puts the
// details on the clipboard to send to the developer; "Clear" removes the row. (The same details are offered in a
// pop-up the first time; this row keeps them available.)
function CrashReportRow({ report, onGone }: { report: CrashReportInfo; onGone: () => void }) {
  const colors = useColors();
  // Whether the details were just copied (the button says so)
  const [copied, setCopied] = useState(false);
  return (
    <SettingRow name="Last crash report" description="The app closed unexpectedly. Copy the details to send to the developer.">
      <View style={styles.crashButtons}>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Copy the crash details"
          onPress={() => { Clipboard.setStringAsync(report.text).then(() => setCopied(true)).catch(() => { /* the button stays as it was */ }); }}
          style={[styles.crashButton, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.crashButtonText, { color: colors.accentText }]}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Clear the crash report"
          onPress={() => { clearCrashReport(report.id).finally(onGone); }}
          style={[styles.crashButton, { borderColor: colors.border, borderWidth: 1 }]}
        >
          <Text style={[styles.crashButtonText, { color: colors.text }]}>Clear</Text>
        </Pressable>
      </View>
    </SettingRow>
  );
}

/* ----- The section ----- */

export default function AboutSection() {
  const colors = useColors();
  // The last crash report, if the phone has one that has not been cleared (Android only; found once when this opens)
  const [crash, setCrash] = useState<CrashReportInfo | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let alive = true;
    readCrashReport().then((found) => {
      if (alive && found && shouldList(found.id, clearedId())) setCrash(found);
    }).catch(() => { /* no row then */ });
    return () => { alive = false; };
  }, []);
  return (
    <SettingsSection title="About">
      {/* Which version this is ("dev": the app is still being developed) */}
      <SettingRow name="WUBRG'r" description={VERSION ? `Version dev ${VERSION}` : undefined} />

      {/* The website, and where the cards come from */}
      <FeedbackRow />
      <LinkRow name="Website" description={SITE_NAME} url={WEBSITE_URL} />
      {/* A download link for the Android app, just under the website. It
          only shows on the website: on a phone the app is already installed. */}
      {Platform.OS === 'web' && <LinkRow name="Download Android App from Google Drive" description={`Latest build: ${androidBuildDay}`} url={ANDROID_APP_URL} />}
      <LinkRow name="Card information and pictures" description="From Scryfall (scryfall.com)" url={SCRYFALL_URL} />

      {/* Whether the server is up: the live badge on the website, a link to
          the status page on the phone */}
      {Platform.OS === 'web'
        ? <ServerStatusRow />
        : <LinkRow name="Server status" description="api.navypirate83.com" url={STATUS_PAGE_URL} />}

      {/* After an unexpected close: the report to copy (Android only; nothing shows when there is none) */}
      {crash && <CrashReportRow report={crash} onGone={() => setCrash(null)} />}

      {/* The fan content notice, with a link to Wizards' policy */}
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: colors.muted }]}>
          WUBRG'r is unofficial Fan Content permitted under the Fan Content Policy. Not
          approved/endorsed by Wizards. Portions of the materials used are property of Wizards
          of the Coast. ©Wizards of the Coast LLC.
        </Text>
      </View>
      <LinkRow name="Fan Content Policy" description="Wizards of the Coast" url={FAN_POLICY_URL} />
      {/* Who made the app. It claims only the app's own code and design, never the cards */}
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: colors.muted }]}>
          App code and design © 2026 NavyPirate83. Card names, images and symbols belong to their owners.
        </Text>
      </View>
    </SettingsSection>
  );
}

// The look: rows at least 52 points tall (room for a finger), and the
// notice in smaller, quieter text
const styles = StyleSheet.create({
  linkRow: {
    minHeight: 52, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m,
    flexDirection: 'row', alignItems: 'center', gap: SPACE.m,
  },
  linkText: { flex: 1 },
  // The status row: name on the left, badge at the right end, wrapping
  // under the name if there isn't room for both
  statusRow: {
    minHeight: 52, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: SPACE.m, rowGap: SPACE.s,
  },
  statusText: { flexGrow: 1, flexShrink: 1, minWidth: 160 },
  name: { fontSize: FONT.body, fontWeight: '600' },
  description: { fontSize: FONT.small, marginTop: 2 },
  crashButtons: { flexDirection: 'row', gap: SPACE.s },
  crashButton: { paddingHorizontal: 14, height: 36, borderRadius: ROUND.large, alignItems: 'center', justifyContent: 'center' },
  crashButtonText: { fontSize: FONT.small, fontWeight: '700' },
  notice: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.m },
  noticeText: { fontSize: FONT.small, lineHeight: 20 },
});
