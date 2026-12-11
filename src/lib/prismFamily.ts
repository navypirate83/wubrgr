/* =====================================================================
   PRISM COMMANDER FAMILIES
   When the same commander leads two or more decks in a PRISM set (say a
   Bracket 2, 3 and 4 version of one commander), the app suggests sharing ONE
   copy of that commander between them. You can accept or say no (you may own
   a copy for each deck already):
     - "Share one copy": nothing changes in the math (the same card name in
       several decks already comes out as one shared card with a mark for each
       deck). The answer is only remembered so the suggestion goes away and the
       decks show as a "family".
     - "Keep separate copies": each of those decks gets a pin on the
       commander (see PinRule in prismStorage.ts), so every deck has its own
       copy with only its own mark.
   The answers are remembered on this device only (not sent to the account):
   that part is in prismFamilyStore.ts. This file is the plain counting part.
   ===================================================================== */

import type { Deck, DeckCard } from './deckStorage';
import type { PrismSet } from './prismStorage';

// A card's name in lowercase, the way PRISM files cards (same as nameKey in prismPlan.ts;
// kept here so this file stays plain code that the checks can load on their own)
const nameKey = (name: string): string => name.trim().toLowerCase();
// Which part of the deck a card is in (no zone means the main deck)
const zoneOf = (card: DeckCard): string => card.zone ?? 'main';
// The cards that are played: not the sideboard, not the maybe board
const playedCards = (deck: Deck): DeckCard[] => deck.cards.filter((c) => zoneOf(c) !== 'side' && zoneOf(c) !== 'maybe');

// One commander that leads two or more decks of the set
export type CommanderGroup = {
  key: string;        // the commander's lowercase name
  name: string;       // the name as shown
  deckIds: string[];  // the decks it leads, in the set's order
};

// What was answered for one commander: shared (one copy) or separate (a copy per deck)
export type FamilyAnswer = 'shared' | 'separate';

// The commanders (command zone cards) that two or more decks of the set have
export function commanderGroups(set: PrismSet, decks: Deck[]): CommanderGroup[] {
  const byKey = new Map<string, CommanderGroup>();
  for (const member of set.decks) {
    const deck = decks.find((d) => d.id === member.deckId);
    if (!deck) continue;
    // A partner pair gives two commanders; each is looked at on its own
    for (const card of deck.cards) {
      if (zoneOf(card) !== 'command') continue;
      const key = nameKey(card.name);
      const group = byKey.get(key) ?? { key, name: card.name, deckIds: [] };
      if (!group.deckIds.includes(deck.id)) group.deckIds.push(deck.id);
      byKey.set(key, group);
    }
  }
  return [...byKey.values()].filter((g) => g.deckIds.length >= 2);
}

// Does any deck of the group already keep this commander to itself (a pin)?
// Then the question has been answered already, by hand.
export const alreadyPinned = (set: PrismSet, group: CommanderGroup): boolean =>
  set.pins.some((p) => p.key === group.key && group.deckIds.includes(p.deckId));


/* ---------------------------------------------------------------------
   WHAT THE FAMILY HAS IN COMMON
   --------------------------------------------------------------------- */

// For a family: how many different cards all its decks play ("shell"), and how
// many only one deck plays. (The cards are counted by name; the sideboard and
// the maybe board don't count.)
export function familyCounts(group: CommanderGroup, decks: Deck[]): { shell: number; only: { deckId: string; count: number }[] } {
  const names = group.deckIds.map((id) => {
    const deck = decks.find((d) => d.id === id);
    return { deckId: id, names: new Set(deck ? playedCards(deck).map((c) => nameKey(c.name)) : []) };
  });
  let shell = 0;
  const all = new Set(names.flatMap((n) => [...n.names]));
  for (const name of all) if (names.every((n) => n.names.has(name))) shell++;
  const only = names.map((n) => ({
    deckId: n.deckId,
    count: [...n.names].filter((name) => names.every((o) => o.deckId === n.deckId || !o.names.has(name))).length,
  }));
  return { shell, only };
}
