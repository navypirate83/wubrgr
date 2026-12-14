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
   A switch under the box, "Search the Magic rules", changes what is searched:
   off (the usual) it searches this app's own Help; on, it searches the Magic:
   The Gathering Comprehensive Rules instead (POST /rules-search). The two are
   kept apart: the rules answers show the rule text they came from, have a
   source that is a rule (not a Help section, so it isn't a link), and have
   their own daily limit on the server. The switch is remembered.
   Under the box a line says how many written answers are left today for the
   search that is switched on (the server counts them: GET /answers-left when
   this opens, and every search reply says it too).
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AppSwitch from '@/components/AppSwitch';
import SearchField, { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import SymbolText from '@/components/SymbolText';
import { useColors } from '@/hooks/useTheme';
import { ApiError, apiRequest } from '@/lib/api';
import { leftWords, type AnswersLeft } from '@/lib/answersLeft';
import { storageGet, storageSet } from '@/lib/storage';
import { topicFor } from './helpTopics';
import { RADIUS, SPACE } from '@/theme/colors';

// One section the server found
export type HelpResult = { topic: string; section: string; title: string; snippet: string; score: number };
// The section an answer came from
type HelpSource = { topic: string; section: string; title: string };

// One rule the server found in the Magic rules: its name, the first words, and its whole text
export type RuleResult = { title: string; snippet: string; text: string };

// Questions offered in the side column, to show what can be asked (about the app, and about the Magic rules)
const EXAMPLES = ['How do I share my binder?', 'How do I scan a card?', 'How do I mark a card as shiny?', 'Does it work without internet?'];
const RULES_EXAMPLES = ['What does trample do?', 'What is priority?', 'Can I block with a tapped creature?', 'How does deathtouch work with trample?'];

type LeftCounts = { help: AnswersLeft; rules: AnswersLeft };

// Where the switch's position is kept on this device (so it stays as it was left)
const RULES_SWITCH_KEY = 'helpSearchRules';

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
  // The "Search the Magic rules" switch, and what the rules search found (null: nothing shown)
  const [rules, setRules] = useState(() => storageGet(RULES_SWITCH_KEY) === '1');
  const [ruleResults, setRuleResults] = useState<RuleResult[] | null>(null);
  // The name of the rule the answer came from (rules search only)
  const [ruleSource, setRuleSource] = useState<string | null>(null);
  // Seconds left to wait after too many searches (0: not waiting)
  const [wait, setWait] = useState(0);
  // Written answers left today, for the Help and for the Magic rules (null: not known, so no line is shown)
  const [counts, setCounts] = useState<LeftCounts | null>(null);

  // Ask the server for the counts when this opens (a failure just means no line is shown)
  useEffect(() => {
    let alive = true;
    apiRequest<LeftCounts>('/answers-left').then((got) => { if (alive) setCounts(got); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // Count the wait down, one second at a time
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // The screen asked for the results to be put away (a topic or link was tapped)
  useEffect(() => { setResults(null); setRuleResults(null); setProblem(''); }, [closeSignal]);

  useEffect(() => { onShowing(results !== null || ruleResults !== null || problem !== ''); }, [results, ruleResults, problem, onShowing]);

  // The switch was flipped: remember it, and start fresh (an old answer belongs to the other search)
  function switchSearch(on: boolean) {
    setRules(on);
    storageSet(RULES_SWITCH_KEY, on ? '1' : '0');
    setQuestion('');
    setResults(null);
    setRuleResults(null);
    setAnswer(null);
    setCovered(null);
    setSource(null);
    setRuleSource(null);
    setProblem('');
  }

  // Ask the server for the Help sections closest in meaning to the question
  async function ask(asked: string = question) {
    const text = asked.trim();
    if (!text || busy || wait > 0) return;
    setBusy(true);
    setProblem('');
    try {
      if (rules) {
        // The Magic rules: the answer's source is a rule, not a Help section
        const reply = await apiRequest<{ results: RuleResult[]; answer?: string | null; covered?: boolean | null; source?: { title: string } | null; left?: AnswersLeft }>('/rules-search', { method: 'POST', body: { question: text } });
        if (reply.left) setCounts((old) => (old ? { ...old, rules: reply.left! } : null));
        setRuleSource(reply.source?.title ?? null);
        setAnswer(reply.answer ?? null);
        setCovered(reply.covered ?? null);
        setRuleResults(reply.results);
      } else {
        const reply = await apiRequest<{ results: HelpResult[]; answer?: string | null; covered?: boolean | null; source?: HelpSource | null; left?: AnswersLeft }>('/help-search', { method: 'POST', body: { question: text } });
        if (reply.left) setCounts((old) => (old ? { ...old, help: reply.left! } : null));
        setSource(reply.source ?? null);
        setAnswer(reply.answer ?? null);
        setCovered(reply.covered ?? null);
        setResults(reply.results);
      }
    } catch (err) {
      setResults(null);
      setRuleResults(null);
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
    if (!text) { setResults(null); setRuleResults(null); setProblem(''); }
  }

  return (
    <View style={side ? styles.sideWrap : styles.wrap}>
      <SearchField
        accessibilityLabel={rules ? 'Ask the Magic rules a question' : 'Ask the Help a question'}
        placeholder={rules ? 'Ask about the Magic rules…' : 'Ask the Help…'}
        value={question}
        onChangeText={type}
        onSubmitEditing={() => ask()}
        maxLength={300}
      />
      {/* Which search this is, right under the box (so the box itself looks the same as ever): off, the app's own Help; on, the Magic: The Gathering rules */}
      <View style={styles.switchRow}>
        <Text style={[styles.switchWord, { color: colors.text }]}>Search the Magic rules</Text>
        <AppSwitch
          value={rules}
          onValueChange={switchSearch}
          accessibilityLabel={rules ? 'Searching the Magic rules. Switch to search the app Help' : 'Searching the app Help. Switch to search the Magic rules'}
        />
      </View>
      <Text style={[styles.note, { color: colors.muted }]}>Press Enter to search. Your question is sent to Cloudflare&apos;s AI.</Text>
      {/* How many written answers are left today for this search */}
      {counts && (
        <Text style={[styles.note, { color: (rules ? counts.rules : counts.help).left > 0 ? colors.muted : colors.error }]} accessibilityLiveRegion="polite">
          {leftWords(rules ? counts.rules : counts.help, rules ? 'rules' : 'sections')}
        </Text>
      )}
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
      {side && !results && !ruleResults && !busy && !problem && wait === 0 && (
        <View style={styles.examples}>
          <Text style={[styles.heading, { color: colors.muted }]}>Try asking</Text>
          <View style={styles.exampleRow}>
            {(rules ? RULES_EXAMPLES : EXAMPLES).map((example) => (
              <Pressable key={example} accessibilityRole="button" onPress={() => { setQuestion(example); void ask(example); }}
                         style={({ pressed }) => [styles.example, { backgroundColor: pressed ? colors.surfaceHover : colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.note, { color: colors.text }]}>{example}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* What the Magic rules search found: the written answer (with the rule it came from), then each matching
          rule with its whole text. Nothing here is a link: there is no Help page for a rule. */}
      {ruleResults && (
        <ScrollView style={[styles.results, !side && styles.resultsShort, { backgroundColor: colors.surface, borderColor: colors.border }]} scrollEnabled={!side} keyboardShouldPersistTaps="handled">
          {ruleResults.length === 0 && <Text style={[styles.empty, { color: colors.muted }]}>No matching rules found. The Magic rules don&apos;t seem to cover that, or try other words.</Text>}
          {answer ? (
            <View style={[styles.answer, { borderBottomColor: colors.border }]}>
              <SymbolText inline style={[styles.answerText, { color: colors.text }]} selectable>{answer}</SymbolText>
              {ruleSource && <Text style={[styles.source, { color: colors.accent }]}>Source: Comprehensive Rules → {ruleSource}</Text>}
              <Text style={[styles.note, { color: colors.muted }]}>Written by AI, so it can be wrong, and it is not an official judge ruling. The rule text below is the real thing.</Text>
            </View>
          ) : covered === false && ruleResults.length > 0 ? (
            <View style={[styles.answer, { borderBottomColor: colors.border }]}>
              <Text style={[styles.answerText, { color: colors.text }]}>The rules I found don&apos;t seem to answer that. These are the closest.</Text>
            </View>
          ) : null}
          {ruleResults.map((rule, index) => (
            <View key={rule.title} style={[styles.row, styles.ruleRow, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[styles.title, { color: colors.text }]}>{rule.title}</Text>
              <SymbolText inline style={[styles.note, { color: colors.muted }]} selectable>{rule.text}</SymbolText>
            </View>
          ))}
        </ScrollView>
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
  note: { fontSize: FONT.small },
  // The "Search the Magic rules" switch and its words
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  switchWord: { fontSize: FONT.small, fontWeight: '600' },
  // One rule in the Magic rules results: its name over its text (not a row with an arrow)
  ruleRow: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
  // In the side column: no extra edges, no height limit, and the example questions as rounded buttons
  sideWrap: { gap: 8 },
  examples: { gap: 7, marginTop: 4 },
  heading: { fontSize: FONT.caption, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  exampleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  example: { borderWidth: 1, borderRadius: ROUND.large, paddingHorizontal: 12, paddingVertical: 8 },
  warn: { borderWidth: 1.5, borderRadius: RADIUS, padding: 10, fontSize: FONT.small, fontWeight: '700' },
  answer: { padding: SPACE.m, gap: 6, borderBottomWidth: 1 },
  answerText: { fontSize: FONT.body, lineHeight: 22 },
  source: { fontSize: FONT.small, fontWeight: '700' },
  results: { flexGrow: 0, borderWidth: 1, borderRadius: RADIUS },
  // Above the page (not in the side column) the results are kept short, so they never push the Help off screen
  resultsShort: { maxHeight: 360 },
  empty: { padding: SPACE.m, fontSize: FONT.small },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: SPACE.m },
  rowText: { flex: 1, gap: 2 },
  title: { fontSize: FONT.body, fontWeight: '700' },
});
