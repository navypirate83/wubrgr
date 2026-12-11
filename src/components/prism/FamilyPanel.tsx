/* =====================================================================
   PRISM: COMMANDER FAMILIES ON THE DECKS TAB
   Two things, both about a commander that leads two or more decks of the set
   (for example a Bracket 2, 3 and 4 version of the same commander):
     1. A SUGGESTION, when the question hasn't been answered yet: "Share one
        copy of this commander between these decks?" with two buttons.
          - "Share one copy": one physical card carries a mark for each deck.
          - "Keep separate copies": each deck gets its own copy of the
            commander (a pin on it), for someone who owns several already.
     2. A FAMILY BOX, once you chose to share: the commander, its decks (each
        with its slot square), and how many cards all the decks play and how
        many only one of them plays.
   The answers are saved on this device only (see lib/prismFamilyStore.ts).
   ===================================================================== */

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '@/components/Button';
import SymbolText from '@/components/SymbolText';
import DeckSquare from './DeckSquare';
import { useColors } from '@/hooks/useTheme';
import { RADIUS } from '@/theme/colors';
import type { Deck } from '@/lib/deckStorage';
import type { PrismSet } from '@/lib/prismStorage';
import { familyCounts, type CommanderGroup } from '@/lib/prismFamily';
import { answerFamily, pendingSuggestions, sharedFamilies } from '@/lib/prismFamilyStore';

type Props = {
  set: PrismSet;
  decks: Deck[];            // all your decks
  onChange: () => void;     // something changed: read the set again
};

export default function FamilyPanel({ set, decks, onChange }: Props) {
  const colors = useColors();
  // Bumped after an answer so the lists below are worked out again
  const [, setAnswered] = useState(0);

  const pending = pendingSuggestions(set, decks);
  const shared = sharedFamilies(set, decks);
  if (pending.length === 0 && shared.length === 0) return null;

  const deckName = (id: string) => decks.find((d) => d.id === id)?.name ?? 'a deck';
  const slotOf = (id: string) => set.decks.find((d) => d.deckId === id)?.slot;

  function answer(group: CommanderGroup, how: 'shared' | 'separate') {
    answerFamily(set, group, how);
    setAnswered((n) => n + 1);
    onChange();
  }

  return (
    <View style={styles.wrap}>
      {/* The questions still waiting for an answer */}
      {pending.map((group) => (
        <View key={group.key} style={[styles.box, { borderColor: colors.accent, backgroundColor: `${colors.accent}14` }]}>
          <SymbolText style={[styles.title, { color: colors.text }]}>{`${group.name} leads ${group.deckIds.length} decks`}</SymbolText>
          <SymbolText style={[styles.text, { color: colors.muted }]}>
            {`${group.deckIds.map(deckName).join(', ')}. Share one copy of it between them? Or keep a separate copy for each deck, if you own more than one.`}
          </SymbolText>
          <View style={styles.buttons}>
            <View style={styles.button}><Button label="Share one copy" icon="checkmark" onPress={() => answer(group, 'shared')} /></View>
            <View style={styles.button}><Button label="Keep separate copies" kind="secondary" onPress={() => answer(group, 'separate')} /></View>
          </View>
        </View>
      ))}

      {/* A family that shares its commander */}
      {shared.map((group) => {
        const counts = familyCounts(group, decks);
        return (
          <View key={group.key} style={[styles.box, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <SymbolText style={[styles.title, { color: colors.text }]}>{`♛ ${group.name}: one shared copy`}</SymbolText>
            {group.deckIds.map((id) => {
              const slot = slotOf(id);
              const only = counts.only.find((o) => o.deckId === id)?.count ?? 0;
              return (
                <View key={id} style={styles.member}>
                  {slot !== undefined && <DeckSquare slot={slot} size={22} />}
                  <SymbolText style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>{deckName(id)}</SymbolText>
                  <Text style={[styles.text, { color: colors.muted }]}>{`${only} only here`}</Text>
                </View>
              );
            })}
            <Text style={[styles.text, { color: colors.muted }]}>{`${counts.shell} cards are played by all ${group.deckIds.length} decks.`}</Text>
          </View>
        );
      })}
    </View>
  );
}

// The look: a bordered box for each question or family
const styles = StyleSheet.create({
  wrap: { gap: 10 },
  box: { borderWidth: 1.5, borderRadius: RADIUS, padding: 12, gap: 6 },
  title: { fontSize: 15, fontWeight: '700' },
  text: { fontSize: 13 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  button: { flexGrow: 1, flexBasis: 150 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  memberName: { flex: 1, fontSize: 14, fontWeight: '600' },
});
