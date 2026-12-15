/* =====================================================================
   THE ADMIN PAGE: HEALTH (/health)
   Only for accounts with the Admin right (anyone else who gets here, by
   typing the address, is sent home; Settings only shows the way in to admins).
   At the top, a People | Health switch moves between the two Admin pages. Then a Services box says whether the things the app leans on (the
   database, Scryfall's search and pictures, file storage) are answering: a
   colored dot AND a word for each, so color is never the only clue.
   Below it, how the server is doing over a range you pick (the last hour, 24
   hours, 7 days or 30 days):
     - three tiles: requests per minute (blue), errors and their share of all
       the traffic (coral), and speed (gold)
     - the slowest routes, and the latest errors (when, which route, and the
       message: nothing about who asked)
   "Speed" is the p95: 95 out of 100 requests were faster than this. The server
   counts requests in speed buckets, so it is an estimate ("under 200 ms").
   On a wide window the three tiles sit in a row and the two lists sit side by
   side; on a phone everything stacks. The file sits in the (tabs) folder so the
   bottom tabs (phones) or the side menu (wide windows) stay up on this page; it
   has no tab button of its own (see (tabs)/_layout.tsx). The Back arrow is the
   header's own, and the range you picked is still picked when you come back.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Redirect, useFocusEffect } from 'expo-router';
import { PickerButton, PickerSheet, SheetRowText, type Anchor } from '@/components/search/PickerSheet';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { RADIUS, PAGE_WIDTHS } from '@/theme/colors';
import Button from '@/components/Button';
import AdminSwitch from '@/components/admin/AdminSwitch';
import { RANGES, getHealth, getHelpSearch, getServices, getStorage, updateHelpSearch, type Health, type HelpSearchStatus, type RangeId, type Services, type Storage, type ServiceStatus } from '@/lib/adminApi';

// The page is never wider than this (points), and wider than WIDE it puts things side by side
const PAGE_MAX_WIDTH = PAGE_WIDTHS.standard;
const WIDE = 700;

// The speed in words: "under 200 ms", "over 1.6 s" (even the slowest bucket was beaten) or a dash (no requests)
function speedText(ms: number | null, open: boolean) {
  if (ms === null) return '—';
  if (open) return `over ${ms / 1000} s`;
  return ms >= 1000 ? `under ${ms / 1000} s` : `under ${ms} ms`;
}

// The speed as short as it can be, for the big tile: "800 ms", "1.6 s", or "over 1.6 s"
function shortSpeed(ms: number | null, open: boolean) {
  if (ms === null) return '—';
  const text = ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`;
  return open ? `over ${text}` : text;
}

// When a failed request happened, short ("Dec 5, 2:41 PM")
const timeText = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// One big tile: a number, what it counts, and a colored bar down its left side
function Tile({ color, value, label, grow }: { color: string; value: string; label: string; grow: boolean }) {
  const colors = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.tile, grow && styles.grow, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: color }]}
    >
      <Text style={[styles.tileValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.tileLabel, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

// A titled box that holds one of the two lists
function ListBox({ title, empty, isEmpty, grow, children }: { title: string; empty: string; isEmpty: boolean; grow: boolean; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.box, grow && styles.grow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.boxTitle, { color: colors.muted }]} accessibilityRole="header">{title}</Text>
      {isEmpty ? <Text style={[styles.emptyText, { color: colors.muted }]}>{empty}</Text> : children}
    </View>
  );
}

export default function HealthScreen() {
  const colors = useColors();
  const { isAdmin } = useAccount();
  const wide = useWindowDimensions().width >= WIDE;

  // The range picked (it stays picked when you come back to the page), and where its drop box is while open
  const [range, setRange] = useState<RangeId>('24h');
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // The numbers (null until the server has answered), or why it couldn't
  const [data, setData] = useState<Health | null>(null);
  const [problem, setProblem] = useState('');

  // Ask the server every time the page is come to, and every time the range changes. (A tab screen stays in
  // memory after the first visit, so without this, coming back later would show the numbers as they were then.)
  useFocusEffect(useCallback(() => {
    if (!isAdmin) return;
    setProblem('');
    getHealth(range).then(setData).catch((err: Error) => setProblem(err.message));
  }, [isAdmin, range]));

  // Someone who isn't an admin has no business here (this comes after every hook, which must always run in the same order)
  if (!isAdmin) return <Redirect href="/" />;

  const rangeLabel = RANGES.find((r) => r.id === range)?.label ?? '';
  // Tiles in a row when wide, stacked on a phone. Same for the two lists.
  const direction = wide ? 'row' : 'column';

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      {/* Which Admin page: Health (here) or People */}
      <AdminSwitch page="health" />

      {/* Are the outside things answering? (not tied to the range below) */}
      <ServicesBox />

      {/* How full the database is */}
      <DatabaseBox />

      {/* The range: the same drop box the Card Finder uses */}
      <View style={styles.rangeRow}>
        <PickerButton accessibilityLabel={`Range: ${rangeLabel}`} onPress={setAnchor} style={styles.rangeBox}>
          <Text style={[styles.rangeText, { color: colors.text }]}>{rangeLabel}</Text>
        </PickerButton>
      </View>
      {anchor && (
        <PickerSheet
          title="Range"
          anchor={anchor}
          items={RANGES}
          current={RANGES.find((r) => r.id === range)}
          keyOf={(r) => r.id}
          labelOf={(r) => r.label}
          renderRow={(r) => <SheetRowText text={r.label} bold={r.id === range} />}
          onPick={(r) => { setAnchor(null); setRange(r.id); }}
          onClose={() => setAnchor(null)}
        />
      )}

      {problem ? <Text style={[styles.problem, { color: colors.danger }]}>{problem}</Text> : null}
      {!data && !problem ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}

      {data && (
        <>
          {/* The three tiles: blue, coral and gold */}
          <View style={[styles.group, { flexDirection: direction }]}>
            <Tile grow={wide} color={colors.manaU} value={String(data.requestsPerMin)} label={`requests per minute · ${data.requests} in all`} />
            <Tile grow={wide} color={colors.manaR} value={String(data.errors)} label={`errors · ${data.errorPercent}% of traffic`} />
            <Tile grow={wide} color={colors.gameChanger} value={shortSpeed(data.p95Ms, data.p95Open)} label="speed · 95 in 100 requests were faster than this" />
          </View>

          {/* The two lists: side by side when wide, stacked on a phone */}
          <View style={[styles.group, { flexDirection: direction }]}>
            <ListBox grow={wide} title="Slowest routes" empty="No requests in this range yet." isEmpty={data.slowest.length === 0}>
              {data.slowest.map((r) => (
                <View key={r.route} style={styles.row}>
                  <Text style={[styles.rowMain, { color: colors.text }]}>{r.route}</Text>
                  <Text style={[styles.rowSub, { color: colors.muted }]}>
                    {speedText(r.p95Ms, r.p95Open)} · average {r.avgMs} ms · {r.requests} requests
                  </Text>
                </View>
              ))}
            </ListBox>
            <ListBox grow={wide} title="Recent errors" empty="No errors in this range." isEmpty={data.recentErrors.length === 0}>
              {data.recentErrors.map((e, i) => (
                <View key={`${e.at}-${i}`} style={styles.row}>
                  <Text style={[styles.rowMain, { color: colors.text }]}>{e.route}</Text>
                  <Text style={[styles.rowSub, { color: colors.muted }]}>{timeText(e.at)}</Text>
                  <Text style={[styles.rowMessage, { color: colors.text }]}>{e.message}</Text>
                </View>
              ))}
            </ListBox>
          </View>
        </>
      )}
      {/* The Help search's chunk count and its "Update search now" button (not tied to the range above) */}
      <HelpSearchBox />
    </ScrollView>
  );
}

// The Services box: one row per outside thing the app leans on, with a dot, a word, and how long it took.
// The dot's color is only a hint; the word beside it says the same thing.
function ServicesBox() {
  const colors = useColors();
  const [data, setData] = useState<Services | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  // Ask the server for the answer. (The server keeps its answer for a minute, so asking again right away is cheap.)
  const load = useCallback(() => {
    setBusy(true);
    setProblem('');
    getServices().then(setData).catch((err: Error) => setProblem(err.message)).finally(() => setBusy(false));
  }, []);
  // Ask every time the page is come to
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Dot colors and words for each status
  const dot: Record<ServiceStatus, string> = { ok: colors.success, slow: colors.gameChanger, busy: colors.gameChanger, down: colors.danger, off: colors.muted };
  const word: Record<ServiceStatus, string> = { ok: 'OK', slow: 'Slow', busy: 'Busy', down: 'Down', off: 'Off' };

  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.boxTitle, { color: colors.muted }]} accessibilityRole="header">Services</Text>
      {problem ? <Text style={{ color: colors.danger }}>{problem}</Text> : null}
      {!data && !problem ? <ActivityIndicator color={colors.accent} /> : null}
      {data?.services.map((s) => (
        <View key={s.id} style={styles.serviceRow} accessible accessibilityLabel={`${s.label}: ${word[s.status]}${s.detail ? `, ${s.detail}` : ''}`}>
          <View style={[styles.dot, { backgroundColor: dot[s.status] }]} />
          <Text style={[styles.serviceName, { color: colors.text }]}>{s.label}</Text>
          <Text style={[styles.serviceWord, { color: colors.muted }]}>
            {word[s.status]}{s.status === 'ok' || s.status === 'slow' ? ` · ${s.ms} ms` : ''}{s.detail ? ` · ${s.detail}` : ''}
          </Text>
        </View>
      ))}
      {data?.checkedAt ? <Text style={{ color: colors.muted, fontSize: FONT.caption }}>Checked {timeText(data.checkedAt)}</Text> : null}
      <Button label={busy ? 'Checking…' : 'Check again'} kind="secondary" disabled={busy} onPress={load} />
    </View>
  );
}

// How full the database is: a titled box with a bar and the numbers. Everybody's binders share it, so the
// bar turns red at 80% as a warning to look into it. If the server can't say, the box just isn't shown.
function DatabaseBox() {
  const colors = useColors();
  const [storage, setStorage] = useState<Storage | null>(null);

  // Read it each time the page is come to
  useFocusEffect(useCallback(() => {
    getStorage().then(setStorage).catch(() => setStorage(null));
  }, []));

  if (!storage || !(storage.limitMb > 0)) return null;
  const full = storage.percent >= 80;
  const share = Math.min(100, Math.max(storage.percent, storage.usedMb > 0 ? 1 : 0));
  return (
    <View
      style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel={`Database storage: ${storage.usedMb} of ${storage.limitMb} megabytes used, ${storage.percent} percent${full ? '. It is getting full.' : ''}`}
    >
      <Text style={[styles.boxTitle, { color: colors.muted }]} accessibilityRole="header">Database storage</Text>
      {/* The bar: the filled part is how much is used */}
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${share}%`, backgroundColor: full ? colors.error : colors.accent }]} />
      </View>
      <Text style={{ color: full ? colors.error : colors.muted, fontSize: FONT.small }}>
        {storage.usedMb} MB of {storage.limitMb} MB used ({storage.percent}%){full ? '. It is getting full.' : ''}
      </Text>
    </View>
  );
}

// The look: a centered column; big tiles with a colored left bar; two boxes of rows
// The Help search: how many chunks it holds, when it was last checked (in UTC, the time the daily check uses),
// and a button to bring it up to date now instead of waiting for midnight UTC
function HelpSearchBox() {
  const colors = useColors();
  const [status, setStatus] = useState<HelpSearchStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  // Read it each time the page is come to
  useFocusEffect(useCallback(() => {
    setNote('');
    getHelpSearch().then(setStatus).catch((err: Error) => setNote(err.message));
  }, []));

  async function update() {
    setBusy(true);
    setNote('');
    try {
      const done = await updateHelpSearch();
      setStatus(done);
      setNote(done.changed || done.removed ? `Updated: ${done.changed} new or changed, ${done.removed} removed.` : 'Already up to date.');
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const checked = status?.checkedAt
    ? `last checked ${new Date(status.checkedAt).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} UTC`
    : 'not checked yet';

  return (
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.boxTitle, { color: colors.muted }]} accessibilityRole="header">Help search</Text>
      {status && <Text style={{ color: colors.text }}>{status.chunks} chunks · {checked}</Text>}
      <Button label={busy ? 'Updating…' : 'Update search now'} kind="secondary" disabled={busy} onPress={update} />
      {note ? <Text style={{ color: colors.muted }} accessibilityLiveRegion="polite">{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { borderWidth: 1, borderRadius: RADIUS, padding: 14, gap: 10, alignSelf: 'stretch' },
  content: { padding: 16, maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', paddingBottom: 40, gap: 12 },
  rangeRow: { flexDirection: 'row' },
  rangeBox: { minWidth: 190 },
  rangeText: { fontSize: FONT.small, fontWeight: '700' },
  problem: { fontSize: FONT.small },
  loading: { marginTop: 40 },
  group: { gap: 12 },
  // Side by side (wide): each takes an equal share. Stacked (phone): left alone, so each is as tall as its contents.
  grow: { flex: 1 },
  tile: { minWidth: 0, borderWidth: 1, borderLeftWidth: 6, borderRadius: RADIUS, padding: 14, gap: 4 },
  tileValue: { fontSize: FONT.title, fontWeight: '800' },
  tileLabel: { fontSize: FONT.small },
  box: { minWidth: 0, borderWidth: 1, borderRadius: RADIUS, padding: 14, gap: 10 },
  track: { height: 8, borderRadius: ROUND.small, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: ROUND.small },
  boxTitle: { fontSize: FONT.caption, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  emptyText: { fontSize: FONT.small },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 11, height: 11, borderRadius: ROUND.small },
  serviceName: { fontSize: FONT.small, fontWeight: '700', flexShrink: 1 },
  serviceWord: { fontSize: FONT.small, flexShrink: 1 },
  row: { gap: 2 },
  rowMain: { fontSize: FONT.small, fontWeight: '700' },
  rowSub: { fontSize: FONT.caption },
  rowMessage: { fontSize: FONT.small },
});
