/* =====================================================================
   THE CONDITION BADGE
   A binder or list keeps a card in different CONDITIONS as separate entries
   (a Near Mint copy and a Lightly Played copy of the same printing are two
   lines, each with its own count). When the same printing appears more than
   once and the only thing that tells those entries apart is the condition, the
   List and Grid views show a small badge (NM, LP...) on each of them, so you can
   tell which is which. A card that differs in anything else (language, foil) is
   told apart by its picture, so it gets no badge. A card with no other
   condition beside it gets none either.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { conditionOf, conditionShort } from './cardEdit.ts';

// What a card needs to have for this (a binder's card or a list's)
type Entry = { key: string; card: { set: string; number: string; face?: number; lang?: string; foil?: boolean; extra?: Record<string, string> } };

// The printing, finish and language that make two entries "the same card but for the condition"
const groupOf = (card: Entry['card']) => `${card.set}/${card.number}/${card.face ?? 0}/${card.lang || 'en'}/${card.foil ? (card.extra?.Foil === 'etched' ? 'etched' : 'foil') : 'normal'}`;

// For each entry that has a different-condition twin: its key and the short condition ("NM", "LP"...)
export function conditionBadges(entries: Entry[]): Map<string, string> {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = groupOf(entry.card);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const badges = new Map<string, string>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const conditions = new Set(members.map((m) => conditionOf(m.card as never)));
    if (conditions.size < 2) continue;
    for (const member of members) badges.set(member.key, conditionShort(conditionOf(member.card as never)));
  }
  return badges;
}
