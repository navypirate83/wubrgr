/* =====================================================================
   A DECK'S "CHAT" WINDOW
   Opened from the chat button in a deck. A chat assistant (like Claude)
   can only LOOK at a deck unless you say otherwise. This window is where
   you say otherwise, for this one deck:
   - the switch "Let chat assistants change this deck" (it stops at once
     when switched off). It only counts while "Deck editing" is on in
     Settings, Chat Assistants, and the window says so when it isn't.
   - the deck's rules for chat: which cards it may add (any card, only
     cards you own, or only cards in binders you pick), whether basic
     lands count, and a budget. You can also just tell the chat assistant
     these, or ask it to change them, and it saves them here.
   - the latest changes a chat assistant made, each with Undo, which puts
     the deck back to how it was just before that change.
   A chat assistant can change the deck's cards, commander and bracket. It
   can't rename or delete the deck, and a card it takes out is moved to the
   maybe board. Only this app can flip the switch (see lib/chatAccess.ts).
   It needs a WUBRG'r account, since the chat assistant talks to the
   account, not to this device.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import AppSwitch from '@/components/AppSwitch';
import Button from '@/components/Button';
import PopupWindow from '@/components/PopupWindow';
import Segmented from '@/components/Segmented';
import TextField from '@/components/TextField';
import { useAccount } from '@/hooks/useAccount';
import { useColors } from '@/hooks/useTheme';
import { loadBinderList } from '@/lib/binderStorage';
import {
  accountDeckId, loadChatAccess, setChatDeck, undoChatChange, type ChatAccess, type ChatChange, type ChatDeck, type ChatPool,
} from '@/lib/chatAccess';
import { askYesNo } from '@/lib/dialogs';
import { serverIdOf } from '@/lib/serverSync';
import { RADIUS, SPACE } from '@/theme/colors';

// The three choices for which cards a chat assistant may add
const POOLS: { value: ChatPool; name: string }[] = [
  { value: 'any', name: 'Any card' },
  { value: 'owned', name: 'Cards I own' },
  { value: 'binders', name: 'Binders' },
];

// "Dec 17, 8:02 AM"
const whenText = (value: string) => new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// A deck nothing has been set for yet
const BLANK = { editable: false, madeByChat: false, rules: { pool: 'any' as ChatPool, binders: [], budget: null, freeBasics: true }, changes: [] };

export default function DeckChatDialog({ deckId, name, onClose, onDeckChanged }: {
  deckId: string;               // the deck's id on this device
  name: string;
  onClose: () => void;
  onDeckChanged: () => void;    // called after an Undo, when the deck's cards have been brought back down
}) {
  const colors = useColors();
  const { serverSignedIn } = useAccount();
  // The deck's id in the account, everything the server said, a problem to show, and "busy" while something is being saved
  const [serverId, setServerId] = useState<string | null>(null);
  const [access, setAccess] = useState<ChatAccess | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // The budget as it is being typed
  const [budgetText, setBudgetText] = useState('');

  const deck: ChatDeck = access?.decks.find((one) => one.id === serverId) ?? { id: serverId ?? '', name, ...BLANK };

  // Ask the server how things stand (sending the deck to the account first, if it has never been there)
  const load = useCallback(async () => {
    try {
      const id = await accountDeckId(deckId);
      const found = await loadChatAccess();
      setServerId(id);
      setAccess(found);
      const budget = found.decks.find((one) => one.id === id)?.rules.budget;
      setBudgetText(budget ? String(budget) : '');
      setProblem('');
    } catch (err) {
      setProblem((err as Error).message || "Couldn't reach your account just now.");
    }
  }, [deckId]);
  useEffect(() => { if (serverSignedIn) void load(); }, [serverSignedIn, load]);

  // Save a change to this deck's switch or rules, showing the result (or the problem)
  async function save(changes: Parameters<typeof setChatDeck>[1]) {
    if (!serverId || !access) return;
    setBusy(true);
    try {
      const next = await setChatDeck(serverId, changes);
      setAccess({ ...access, decks: access.decks.some((one) => one.id === next.id) ? access.decks.map((one) => (one.id === next.id ? next : one)) : [...access.decks, next] });
      setBudgetText(next.rules.budget ? String(next.rules.budget) : '');
      setProblem('');
    } catch (err) {
      setProblem((err as Error).message || "Couldn't save that just now.");
    } finally {
      setBusy(false);
    }
  }

  // The binders that are in the account (a chat assistant can only count those), with their account ids
  const binders = loadBinderList()
    .map((binder) => ({ id: serverIdOf('binder', binder.id), name: binder.name }))
    .filter((binder): binder is { id: string; name: string } => Boolean(binder.id));

  function choosePool(pool: ChatPool) {
    if (pool === deck.rules.pool) return;
    // "Binders" starts with every binder ticked off but one: the first, so the rule is never empty
    if (pool === 'binders') {
      if (binders.length === 0) { setProblem('You have no binders in your account yet.'); return; }
      void save({ rules: { binders: deck.rules.binders.length > 0 ? deck.rules.binders : [binders[0].id] } });
    } else {
      void save({ rules: { pool } });
    }
  }

  function toggleBinder(id: string) {
    const picked = deck.rules.binders.includes(id) ? deck.rules.binders.filter((one) => one !== id) : [...deck.rules.binders, id];
    // The last one can't be un-ticked: choose "Any card" or "Cards I own" instead
    if (picked.length === 0) { setProblem('Keep at least one binder, or choose Any card or Cards I own.'); return; }
    void save({ rules: { binders: picked } });
  }

  function saveBudget() {
    const typed = budgetText.trim().replace(/^\$/, '');
    if (typed === '') { if (deck.rules.budget !== null) void save({ rules: { budget: null } }); return; }
    const amount = Number(typed);
    if (!Number.isFinite(amount) || amount <= 0) { setProblem('The budget is a number of dollars, like 100. Leave it empty for no budget.'); return; }
    if (amount !== deck.rules.budget) void save({ rules: { budget: amount } });
  }

  async function undo(change: ChatChange) {
    const later = deck.changes.findIndex((one) => one.id === change.id);
    const also = later > 0 ? ` The ${later === 1 ? 'change' : `${later} changes`} made after it ${later === 1 ? 'is' : 'are'} undone too.` : '';
    const sure = await askYesNo(
      'Undo this change?',
      `"${change.summary}" will be undone: whatever it changed (cards, commander, bracket or rules for chat) goes back to how it was just before.${also} If cards are put back, anything you changed in the deck yourself since then is lost too.`,
      'Undo', 'Keep',
    );
    if (!sure) return;
    setBusy(true);
    try {
      await undoChatChange(deckId, change.id);
      onDeckChanged();
      await load();
    } catch (err) {
      setProblem((err as Error).message || "Couldn't undo that just now.");
    } finally {
      setBusy(false);
    }
  }

  const small = [styles.small, { color: colors.muted }];
  return (
    <PopupWindow title="Chat assistant" onClose={onClose} buttons={[{ label: 'Close', onPress: onClose, kind: 'secondary' }]}>
      {/* Not signed in: a chat assistant talks to your account, so there is nothing to switch */}
      {!serverSignedIn && (
        <Text style={[styles.text, { color: colors.text }]}>
          A chat assistant, like Claude, works with your WUBRG'r account. Log in first, then connect it in Settings, Chat Assistants.
        </Text>
      )}
      {serverSignedIn && !access && problem === '' && <ActivityIndicator color={colors.accent} />}

      {serverSignedIn && access && (
        <View style={styles.column}>
          {/* The account's own switch is off: this deck's switch can be set, but nothing happens until that is on */}
          {!access.deckEditing && (
            <View style={[styles.note, { borderColor: colors.border, backgroundColor: colors.bg }]}>
              <Text style={[styles.text, { color: colors.text }]}>
                Deck editing is off for your account, so a chat assistant can't change any deck yet.
              </Text>
              <Button label="Open Settings" icon="settings-outline" size="compact" kind="secondary" onPress={() => { onClose(); router.push('/settings'); }} />
            </View>
          )}

          {/* This deck's switch */}
          <View style={styles.switchRow}>
            <Text style={[styles.name, { color: colors.text }]}>Let chat assistants change this deck</Text>
            <AppSwitch value={deck.editable} disabled={busy} onValueChange={(on) => { void save({ editable: on }); }} accessibilityLabel={`Let chat assistants change ${name}`} />
          </View>
          <Text style={small}>
            On: it can change this deck's cards, commander and bracket. A card it takes out moves to the maybe board. It can't delete or rename the deck, or touch your binders or lists. Switch it off any time: it stops at once.
          </Text>
          {deck.madeByChat && <Text style={small}>This deck was made by a chat assistant.</Text>}

          {/* The deck's rules for chat */}
          <Text style={[styles.heading, { color: colors.muted }]} accessibilityRole="header">Rules for chat</Text>
          <Text style={[styles.name, { color: colors.text }]}>Cards it may add</Text>
          <Segmented label="Cards a chat assistant may add" value={deck.rules.pool} options={POOLS} onChange={choosePool} />
          {deck.rules.pool === 'binders' && (
            <View style={[styles.binders, { borderColor: colors.border }]}>
              {binders.map((binder) => {
                const picked = deck.rules.binders.includes(binder.id);
                return (
                  <Pressable
                    key={binder.id} accessibilityRole="checkbox" accessibilityState={{ checked: picked }} accessibilityLabel={binder.name}
                    disabled={busy} onPress={() => toggleBinder(binder.id)} style={styles.binderRow}
                  >
                    <Ionicons name={picked ? 'checkbox' : 'square-outline'} size={22} color={picked ? colors.accent : colors.muted} />
                    <Text style={[styles.text, { color: colors.text, flex: 1 }]} numberOfLines={1}>{binder.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {/* Basic lands don't count: only worth asking when the cards are limited */}
          {deck.rules.pool !== 'any' && (
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: deck.rules.freeBasics }} accessibilityLabel="Basic lands don't count"
              disabled={busy} onPress={() => { void save({ rules: { freeBasics: !deck.rules.freeBasics } }); }} style={styles.binderRow}
            >
              <Ionicons name={deck.rules.freeBasics ? 'checkbox' : 'square-outline'} size={22} color={deck.rules.freeBasics ? colors.accent : colors.muted} />
              <Text style={[styles.text, { color: colors.text, flex: 1 }]}>Basic lands don't count</Text>
            </Pressable>
          )}
          <Text style={small}>
            {deck.rules.pool === 'any' ? 'Any real card, owned or not. Cards you don\'t own are marked in the deck as usual, so you can see what to buy.'
              : deck.rules.pool === 'owned' ? `Only cards in your binders, and no more copies than you own${deck.rules.freeBasics ? ', except basic lands' : ', basic lands included'}. Anything else is refused.`
                : `Only cards in the binders ticked here, and no more copies than they hold${deck.rules.freeBasics ? ', except basic lands' : ', basic lands included'}. Anything else is refused.`}
          </Text>
          <View style={styles.budgetRow}>
            <View style={styles.budgetBox}>
              <TextField
                label="Budget (US dollars)" value={budgetText} onChangeText={setBudgetText} placeholder="None"
                keyboardType="decimal-pad" returnKeyType="done" maxLength={9} onBlur={saveBudget} onSubmitEditing={saveBudget}
              />
            </View>
          </View>
          <Text style={small}>A guide, not a lock: the chat assistant is told when a change puts the deck over, and tells you. The maybe board isn't counted.</Text>
          <Text style={small}>You can also just tell the chat assistant these rules, or ask it to change them. They stay with the deck.</Text>

          {/* What a chat assistant changed, newest first */}
          <Text style={[styles.heading, { color: colors.muted }]} accessibilityRole="header">Changes made from chat</Text>
          {deck.changes.length === 0 && <Text style={small}>None yet.</Text>}
          {deck.changes.map((change) => (
            <View key={change.id} style={[styles.change, { borderTopColor: colors.border }]}>
              <View style={styles.changeText}>
                <Text style={[styles.name, { color: colors.text }]}>{change.summary}</Text>
                <Text style={small}>{change.madeBy ? `${change.madeBy} · ` : ''}{whenText(change.at)}</Text>
              </View>
              <Button label="Undo" size="compact" kind="secondary" disabled={busy} onPress={() => { void undo(change); }} accessibilityLabel={`Undo: ${change.summary}`} />
            </View>
          ))}
        </View>
      )}

      {problem !== '' && <Text style={[styles.text, { color: colors.danger, marginTop: SPACE.m }]} accessibilityRole="alert">{problem}</Text>}
    </PopupWindow>
  );
}

// The look: one column of settings, with small gray headings between its three parts
const styles = StyleSheet.create({
  column: { gap: SPACE.s },
  text: { fontSize: FONT.body },
  small: { fontSize: FONT.small, lineHeight: 20 },
  name: { fontSize: FONT.body, fontWeight: '600', flex: 1 },
  heading: { fontSize: FONT.small, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: SPACE.l },
  note: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS, padding: SPACE.m, gap: SPACE.s, alignItems: 'flex-start' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, minHeight: 44 },
  binders: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS, paddingHorizontal: SPACE.m },
  binderRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 44 },
  budgetRow: { flexDirection: 'row', marginTop: SPACE.s },
  budgetBox: { flex: 1, maxWidth: 220 },
  change: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  changeText: { flex: 1 },
});
