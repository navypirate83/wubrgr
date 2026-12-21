/* =====================================================================
   THE ADMIN PAGE: CHAT ACTIVITY (/activity)
   Only for accounts with the Admin right (anyone else who gets here by
   typing the address is sent home; Settings only shows the way in to
   admins). It lists what chat assistants did on the admin's OWN decks
   through the chat door: looked at something, changed a deck, were refused
   (a banned card, editing switched off, an ability that does not exist) or
   the admin pressed Undo. Newest first, 100 lines at a time. It is read
   only: nothing here can change or delete a line.
   Above the list: a search box (deck, ability, sentence or who), and chips
   that show only one kind of result. The "Copy these lines" button copies
   exactly the lines now showing as plain text (the time in UTC), which is
   how the log is taken out to show somebody. Each result has a word AND a
   colour, so colour is never the only clue.
   The file sits in the (tabs) folder so the bottom tabs (phones) or the
   side menu (wide windows) stay up on this page; it has no tab button of
   its own (see (tabs)/_layout.tsx). Back is the header's own.
   ===================================================================== */

import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import Button from '@/components/Button';
import SearchField, { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import { useAccount } from '@/hooks/useAccount';
import { useAnnouncer } from '@/hooks/useAnnouncer';
import { useColors } from '@/hooks/useTheme';
import { getChatActivity } from '@/lib/adminApi';
import { ACTIVITY_FILTERS, RESULT_LABEL, countFor, linesToText, visibleLines, type ActivityFilter, type ActivityLine, type ActivityResult } from '@/lib/chatActivity';
import { FONT } from '@/theme/fonts';
import { ROUND } from '@/theme/radius';
import { PAGE_WIDTHS, RADIUS } from '@/theme/colors';

// The page is never wider than this (points)
const PAGE_MAX_WIDTH = PAGE_WIDTHS.standard;

// A line's time, short ("Dec 21, 2:02 PM"), in the viewer's own time zone
const timeText = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function ChatActivityScreen() {
  const colors = useColors();
  const { isAdmin } = useAccount();
  const { announce } = useAnnouncer();

  // The lines loaded so far (undefined until the server answers), whether older ones are waiting, and why a load failed
  const [lines, setLines] = useState<ActivityLine[] | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [problem, setProblem] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  // The chip picked, the search box, and the line shown after copying
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');

  // Ask the server every time the page is come to (a tab screen stays in memory, so without this, coming back
  // later would show the lines as they were then). This starts again from the newest 100.
  const load = useCallback(() => {
    setProblem('');
    getChatActivity(0)
      .then((reply) => { setLines(reply.lines); setMore(reply.more); })
      .catch((err: Error) => { setLines(undefined); setProblem(err.message); });
  }, []);
  useFocusEffect(useCallback(() => { if (isAdmin) load(); }, [isAdmin, load]));

  // "Show 100 more": the next older lines go on the end
  const showMore = useCallback(() => {
    if (!lines || loadingMore) return;
    setLoadingMore(true);
    getChatActivity(lines.length)
      .then((reply) => { setLines((now) => [...(now ?? []), ...reply.lines]); setMore(reply.more); })
      .catch((err: Error) => setProblem(err.message))
      .finally(() => setLoadingMore(false));
  }, [lines, loadingMore]);

  // The lines the chip and the search box leave showing
  const shown = useMemo(() => visibleLines(lines ?? [], filter, query), [lines, filter, query]);

  // Copy what is showing, as plain text
  const copy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(linesToText(shown));
      setNote(`${shown.length} ${shown.length === 1 ? 'line' : 'lines'} copied.`);
      announce('Lines copied to the clipboard.');
    } catch {
      setNote("Couldn't copy. Try again.");
    }
  }, [shown, announce]);

  // Someone who isn't an admin has no business here (this comes after every hook, which must always run in the same order)
  if (!isAdmin) return <Redirect href="/" />;

  // The colour for each result (the word beside it says the same thing)
  const resultColor: Record<ActivityResult, string> = { looked: colors.manaU, changed: colors.success, refused: colors.danger, undone: colors.gameChanger };

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <FlatList
        data={shown}
        keyExtractor={(l) => l.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // At the top: the search box, the chips and the copy line
        ListHeaderComponent={(
          <View style={styles.header}>
            <SearchField
              accessibilityLabel="Search chat activity"
              placeholder="Search deck, ability or words"
              wrapStyle={TOP_SEARCH_PLACE}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.chips}>
              {ACTIVITY_FILTERS.map((f) => {
                const on = filter === f.id;
                return (
                  <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ selected: on }}
                             onPress={() => setFilter(f.id)}
                             style={[styles.chip, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : 'transparent' }]}>
                    <Text style={[styles.chipText, { color: on ? colors.accentText : colors.text }]}>{f.label} {countFor(lines ?? [], f.id)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {note ? <Text style={[styles.note, { color: colors.success }]} accessibilityLiveRegion="polite">{note}</Text> : null}
          </View>
        )}
        // Still loading, couldn't load, nothing yet, or nothing matches
        ListEmptyComponent={
          lines === undefined && !problem ? <ActivityIndicator color={colors.accent} style={styles.loading} />
            : problem ? (
              <View style={styles.empty}>
                <Text style={[styles.emptyText, { color: colors.error }]}>{problem}</Text>
                <Button label="Try again" kind="secondary" onPress={load} />
              </View>
            ) : (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {(lines ?? []).length === 0 ? 'Nothing yet. When a chat assistant looks at or changes your decks, it shows up here.' : 'No lines match that.'}
              </Text>
            )
        }
        renderItem={({ item }) => (
          <View
            accessible
            accessibilityLabel={`${RESULT_LABEL[item.result]}. ${item.what}. ${item.deckName || 'No deck'}, ${item.ability}, ${item.madeBy}. ${timeText(item.at)}.`}
            style={[styles.line, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.lineTop}>
              <Text style={[styles.result, { color: resultColor[item.result], borderColor: resultColor[item.result] }]}>{RESULT_LABEL[item.result]}</Text>
              <Text style={[styles.when, { color: colors.muted }]}>{timeText(item.at)}</Text>
            </View>
            <Text style={[styles.what, { color: colors.text }]}>{item.what}</Text>
            <Text style={[styles.meta, { color: colors.muted }]}>
              {[item.deckName, item.ability, item.madeBy].filter(Boolean).join(' · ')}
            </Text>
          </View>
        )}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        // At the bottom: "Show 100 more" while older lines wait, and the copy button
        ListFooterComponent={lines && lines.length > 0 ? (
          <View style={styles.footer}>
            {more ? <Button label={loadingMore ? 'Loading…' : 'Show 100 more'} kind="secondary" disabled={loadingMore} onPress={showMore} /> : null}
            <Button label="Copy these lines" onPress={copy} disabled={shown.length === 0} />
          </View>
        ) : undefined}
      />
    </View>
  );
}

// The look: a centred column of boxes, each with a result word, a sentence and a small grey line
const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, paddingTop: TOP_SEARCH_GAP, maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  header: { gap: 10, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: ROUND.pill, borderWidth: 1.5 },
  chipText: { fontSize: FONT.small, fontWeight: '600' },
  note: { fontSize: FONT.small, fontWeight: '600' },
  loading: { marginTop: 40 },
  empty: { alignItems: 'center', gap: 12, marginTop: 30 },
  emptyText: { fontSize: FONT.small, textAlign: 'center', marginTop: 20 },
  line: { borderWidth: 1, borderRadius: RADIUS, padding: 12, gap: 4 },
  lineTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  result: { fontSize: FONT.caption, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', borderWidth: 1.5, borderRadius: ROUND.pill, paddingHorizontal: 10, paddingVertical: 2 },
  when: { fontSize: FONT.caption },
  what: { fontSize: FONT.body },
  meta: { fontSize: FONT.caption },
  gap: { height: 8 },
  footer: { gap: 10, marginTop: 14 },
});
