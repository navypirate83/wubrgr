/* =====================================================================
   "ASK THE HELP": SEARCH THE INSTRUCTIONS BY MEANING
   A box at the very top of the Help screen. Type a question and press Enter:
   the server (POST /help-search) gives back a short answer written by an AI
   from the Help, and the three sections closest in meaning, even when they
   use different words. Tapping one jumps to it.
   Only for people signed in to their account (the screen leaves the box
   out otherwise). It searches when Enter is pressed, not on every letter,
   because each search asks an AI service and there's a limit of 10 a
   minute. Past the limit, a warning counts down the wait.
   In the left column of a wide window ("side"), it also offers a few
   example questions to tap before anything has been asked, and its results
   run as long as they need (the column scrolls).
   ===================================================================== */

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import SearchField, { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import { useColors } from '@/hooks/useTheme';
import { ApiError, apiRequest } from '@/lib/api';
import { topicFor } from './helpTopics';
import { RADIUS, SPACE } from '@/theme/colors';

// One section the server found
export type HelpResult = { topic: string; section: string; title: string; snippet: string; score: number };
// The section an answer came from
type HelpSource = { topic: string; section: string; title: string };

// Questions offered in the side column, to show what can be asked
const EXAMPLES = ['How do I share my binder?', 'How do I scan a card?', 'How do I mark a card as shiny?', 'Does it work without internet?'];

// How long to wait after too many searches (the server counts searches per minute)
const WAIT_SECONDS = 60;

export default function HelpSearch({ onPick, closeSignal, onShowing, side }: {
  onPick: (result: HelpResult) => void;
  side?: boolean;                            // drawn in the left column of a wide window
  closeSignal: number;                       // the screen changes this number to put the results away
  onShowing: (showing: boolean) => void;     // tells the screen whether results are on show
}) {
  const colors = useColors();
  const [question, setQuestion] = useState('');
  const [results, setResults] = useState<HelpResult[] | null>(null);
  // The written answer, and whether the Help covers the question (null: no answer was written)
  const [answer, setAnswer] = useState<string | null>(null);
  const [covered, setCovered] = useState<boolean | null>(null);
  // The Help section the answer came from
  const [source, setSource] = useState<HelpSource | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // Seconds left to wait after too many searches (0: not waiting)
  const [wait, setWait] = useState(0);

  // Count the wait down, one second at a time
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // The screen asked for the results to be put away (a topic or link was tapped)
  useEffect(() => { setResults(null); setProblem(''); }, [closeSignal]);

  useEffect(() => { onShowing(results !== null || problem !== ''); }, [results, problem, onShowing]);

  // Ask the server for the Help sections closest in meaning to the question
  async function ask(asked: string = question) {
    const text = asked.trim();
    if (!text || busy || wait > 0) return;
    setBusy(true);
    setProblem('');
    try {
      const reply = await apiRequest<{ results: HelpResult[]; answer?: string | null; covered?: boolean | null; source?: HelpSource | null }>('/help-search', { method: 'POST', body: { question: text } });
      setSource(reply.source ?? null);
      setAnswer(reply.answer ?? null);
      setCovered(reply.covered ?? null);
      setResults(reply.results);
    } catch (err) {
      setResults(null);
      // 429 is the server saying "too many": count down instead of showing its message
      if (err instanceof ApiError && err.status === 429) setWait(WAIT_SECONDS);
      else setProblem((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Emptying the box also puts the results away
  function type(text: string) {
    setQuestion(text);
    if (!text) { setResults(null); setProblem(''); }
  }

  return (
    <View style={side ? styles.sideWrap : styles.wrap}>
      <SearchField
        accessibilityLabel="Ask the Help a question"
        placeholder="Ask the Help…"
        value={question}
        onChangeText={type}
        onSubmitEditing={() => ask()}
        maxLength={300}
      />
      <Text style={[styles.note, { color: colors.muted }]}>Press Enter to search. Your question is sent to Cloudflare&apos;s AI.</Text>
      {/* (the answer is written by an AI, so it says so, and the sections stay right under it to check it) */}

      {/* The warning after too many searches */}
      {wait > 0 && (
        <Text style={[styles.warn, { borderColor: colors.error, color: colors.error }]} accessibilityRole="alert">
          Too many searches. Please wait {wait} {wait === 1 ? 'second' : 'seconds'}.
        </Text>
      )}
      {busy && <ActivityIndicator color={colors.accent} />}
      {problem ? <Text style={[styles.note, { color: colors.error }]}>{problem}</Text> : null}

      {/* Side column, nothing asked yet: example questions (tapping one asks it) */}
      {side && !results && !busy && !problem && wait === 0 && (
        <View style={styles.examples}>
          <Text style={[styles.heading, { color: colors.muted }]}>Try asking</Text>
          <View style={styles.exampleRow}>
            {EXAMPLES.map((example) => (
              <Pressable key={example} accessibilityRole="button" onPress={() => { setQuestion(example); void ask(example); }}
                         style={({ pressed }) => [styles.example, { backgroundColor: pressed ? colors.surfaceHover : colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.note, { color: colors.text }]}>{example}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* What was found, closest first */}
      {results && (
        // (the list scrolls by itself, so on a small screen it never pushes the Help off the page)
        <ScrollView style={[styles.results, !side && styles.resultsShort, { backgroundColor: colors.surface, borderColor: colors.border }]} scrollEnabled={!side} keyboardShouldPersistTaps="handled">
          {results.length === 0 && <Text style={[styles.empty, { color: colors.muted }]}>Nothing found.</Text>}

          {/* The written answer, or a plain "the Help doesn't say" */}
          {answer ? (
            <View style={[styles.answer, { borderBottomColor: colors.border }]}>
              <Text style={[styles.answerText, { color: colors.text }]} selectable>{answer}</Text>
              {/* The receipt: exactly which part of the Help this came from. Tapping it opens that part. */}
              {source && (
                <Pressable accessibilityRole="link" onPress={() => onPick({ ...source, snippet: '', score: 1 })}>
                  <Text style={[styles.source, { color: colors.accent }]}>Source: Help → {topicFor(source.topic)?.title ?? source.topic} → {source.title}</Text>
                </Pressable>
              )}
              <Text style={[styles.note, { color: colors.muted }]}>Written by AI, so it can be wrong. The source holds the real instructions.</Text>
            </View>
          ) : covered === false ? (
            <View style={[styles.answer, { borderBottomColor: colors.border }]}>
              <Text style={[styles.answerText, { color: colors.text }]}>The Help doesn&apos;t seem to answer that. These are the closest sections.</Text>
            </View>
          ) : null}
          {results.map((result, index) => (
            <Pressable
              key={result.section}
              accessibilityRole="link"
              onPress={() => onPick(result)}
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
                pressed && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <View style={styles.rowText}>
                <Text style={[styles.title, { color: colors.text }]}>{result.title}</Text>
                <Text style={[styles.note, { color: colors.muted }]} numberOfLines={2}>{result.snippet}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// The look: the box, a quiet line under it, then a bordered list of results
const styles = StyleSheet.create({
  wrap: { gap: 6, ...TOP_SEARCH_PLACE, paddingHorizontal: SPACE.l, paddingTop: TOP_SEARCH_GAP, paddingBottom: 6 },
  note: { fontSize: 13 },
  // In the side column: no extra edges, no height limit, and the example questions as rounded buttons
  sideWrap: { gap: 8 },
  examples: { gap: 7, marginTop: 4 },
  heading: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  exampleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  example: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  warn: { borderWidth: 1.5, borderRadius: RADIUS, padding: 10, fontSize: 14, fontWeight: '700' },
  answer: { padding: SPACE.m, gap: 6, borderBottomWidth: 1 },
  answerText: { fontSize: 15, lineHeight: 21 },
  source: { fontSize: 13, fontWeight: '700' },
  results: { flexGrow: 0, borderWidth: 1, borderRadius: RADIUS },
  // Above the page (not in the side column) the results are kept short, so they never push the Help off screen
  resultsShort: { maxHeight: 360 },
  empty: { padding: SPACE.m, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: SPACE.m },
  rowText: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
});
