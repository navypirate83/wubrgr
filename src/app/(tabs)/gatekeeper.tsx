/* =====================================================================
   THE ADMIN PAGE: GATEKEEPER (/gatekeeper)
   Only for accounts with the Admin right (anyone else is sent home). The
   Gatekeeper is a checker that runs on the owner's computer: it looks at
   each saved scan photo and says whether the card on record is right. The
   computer sends the results to the server, and this page shows them.
   It is read only: approving photos happens on the computer.
   At the top: any failure in red, the last run's numbers and how many
   photos wait for approval. Below: one box per photo, with chips to pick
   which kind show.
   ===================================================================== */

import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect } from 'expo-router';
import AdminSwitch from '@/components/admin/AdminSwitch';
import Button from '@/components/Button';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { getGatekeeper } from '@/lib/adminApi';
import { GATE_FILTERS, VERDICT_LABEL, fixText, gateCounts, visibleItems, type GateFilter, type GateSummary, type Verdict } from '@/lib/gatekeeper';
import { FONT } from '@/theme/fonts';
import { ROUND } from '@/theme/radius';
import { PAGE_WIDTHS, RADIUS } from '@/theme/colors';

// A time, short ("Dec 27, 12:33 PM"), in the viewer's own time zone
const timeText = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function GatekeeperScreen() {
  const colors = useColors();
  const { isAdmin } = useAccount();
  // What the server sent (undefined until it answers), why a load failed, and the chip picked
  const [summary, setSummary] = useState<GateSummary | undefined>(undefined);
  const [problem, setProblem] = useState('');
  const [filter, setFilter] = useState<GateFilter>('check');

  // Ask the server every time the page is come to
  const load = useCallback(() => {
    setProblem('');
    getGatekeeper()
      .then(setSummary)
      .catch((err: Error) => { setSummary(undefined); setProblem(err.message); });
  }, []);
  useFocusEffect(useCallback(() => { if (isAdmin) load(); }, [isAdmin, load]));

  // Someone who isn't an admin has no business here (after every hook)
  if (!isAdmin) return <Redirect href="/" />;

  // The run whose numbers and photos show: the newest, or the last good one if the newest failed
  const latest = summary?.latest ?? null;
  const run = latest && !latest.ok && summary?.lastGood ? summary.lastGood : latest;
  const items = run?.items ?? [];
  const counts = gateCounts(items);
  // The colour for each verdict (the word beside it says the same thing)
  const verdictColor: Record<Verdict, string> = { right: colors.success, wrong: colors.danger, unsure: colors.gameChanger, none: colors.muted };
  const box = [styles.box, { backgroundColor: colors.surface, borderColor: colors.border }];

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <FlatList
        data={visibleItems(items, filter)}
        keyExtractor={(item) => String(item.n)}
        contentContainerStyle={styles.content}
        // At the top: the People | Health | Gatekeeper bar, then the summary and the chips
        ListHeaderComponent={(
          <View style={styles.header}>
            <AdminSwitch page="gatekeeper" />
            {latest && !latest.ok ? (
              <View style={[styles.box, { borderColor: colors.danger, borderWidth: 2 }]}>
                <Text style={[styles.strong, { color: colors.danger }]}>The last run had a problem ({timeText(latest.ranAt)}).</Text>
                {latest.problems.map((line) => <Text key={line} style={[styles.body, { color: colors.danger }]}>{line}</Text>)}
                {run !== latest ? <Text style={[styles.small, { color: colors.danger }]}>The results below are from the last good run.</Text> : null}
              </View>
            ) : null}
            {run ? (
              <>
                <View style={box}>
                  <Text style={[styles.strong, { color: colors.text }]}>Last {run === latest ? '' : 'good '}run: {timeText(run.ranAt)}</Text>
                  {summary?.lastHeard ? <Text style={[styles.small, { color: colors.muted }]}>Last heard from your computer: {timeText(summary.lastHeard)}</Text> : null}
                  <View style={styles.numbers}>
                    {([['right', counts.right, colors.success], ['wrong', counts.wrong, colors.danger], ['unsure', counts.unsure, colors.gameChanger], ['real cards found', `${counts.found} of ${counts.looked}`, colors.text]] as const).map(([label, value, color]) => (
                      <View key={label} style={styles.number}>
                        <Text style={[styles.big, { color }]}>{value}</Text>
                        <Text style={[styles.small, { color: colors.text }]}>{label}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={[styles.strong, { color: colors.text }]}>
                    {summary?.waiting === 1 ? '1 photo is' : `${summary?.waiting ?? 0} photos are`} waiting for your approval.
                  </Text>
                  <Text style={[styles.small, { color: colors.muted }]}>Approve on your computer. Right answers in a row without a mistake: {latest?.streak ?? 0}.</Text>
                </View>
                <View style={styles.chips}>
                  {GATE_FILTERS.map((f) => {
                    const on = filter === f.id;
                    return (
                      <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setFilter(f.id)}
                                 style={[styles.chip, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : 'transparent' }]}>
                        <Text style={[styles.chipText, { color: on ? colors.accentText : colors.text }]}>{f.label} {visibleItems(items, f.id).length}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
          </View>
        )}
        // Still loading, couldn't load, nothing yet, or nothing matches
        ListEmptyComponent={
          summary === undefined && !problem ? <ActivityIndicator color={colors.accent} style={styles.empty} />
            : problem ? (
              <View style={styles.empty}>
                <Text style={[styles.small, { color: colors.danger }]}>{problem}</Text>
                <Button label="Try again" kind="secondary" onPress={load} />
              </View>
            ) : (
              <Text style={[styles.small, styles.empty, { color: colors.muted }]}>
                {!latest ? 'Nothing yet. Results show here after your computer sends a run.' : 'No photos of that kind.'}
              </Text>
            )
        }
        renderItem={({ item }) => (
          <View accessible style={box}>
            <View style={styles.lineTop}>
              <Text style={[styles.result, { color: verdictColor[item.verdict], borderColor: verdictColor[item.verdict] }]}>{VERDICT_LABEL[item.verdict]}</Text>
              <Text style={[styles.small, { color: colors.muted }]}>Photo {item.n}</Text>
            </View>
            <Text style={[styles.body, { color: colors.text }]}>{item.reason}</Text>
            {item.fix ? <Text style={[styles.body, styles.strong, { color: colors.text }]}>{fixText(item.fix)}</Text> : null}
          </View>
        )}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
      />
    </View>
  );
}

// The look: a centred column of boxes, the same as the other Admin pages
const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, maxWidth: PAGE_WIDTHS.standard, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  header: { gap: 10, marginBottom: 12 },
  box: { borderWidth: 1, borderRadius: RADIUS, padding: 12, gap: 4 },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8, rowGap: 8 },
  number: { flexGrow: 1, flexBasis: '45%' },
  big: { fontSize: FONT.heading, fontWeight: '800' },
  strong: { fontSize: FONT.body, fontWeight: '700' },
  body: { fontSize: FONT.body },
  small: { fontSize: FONT.small },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: ROUND.pill, borderWidth: 1.5 },
  chipText: { fontSize: FONT.small, fontWeight: '600' },
  lineTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  result: { fontSize: FONT.caption, fontWeight: '800', textTransform: 'uppercase', borderWidth: 1.5, borderRadius: ROUND.pill, paddingHorizontal: 10, paddingVertical: 2 },
  empty: { alignItems: 'center', textAlign: 'center', gap: 12, marginTop: 30 },
  gap: { height: 8 },
});
