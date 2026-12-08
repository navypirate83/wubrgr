/* =====================================================================
   THE BARS ON A SHARED DECK PAGE
   A shared deck is shown as the command zone on top, then the rest of the
   deck split into groups that follow the sort (A, B, C... by name; Creature,
   Enchantment... by type; and so on). The sideboard has a tab of its own and
   is grouped the same way.
   The command zone always keeps its label. With the Headers switch off (or
   a sort that has no groups, like price) the cards under it get one plain
   "Deck" label, so the commander doesn't blend into them.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { headerFor, type BinderSort, type SortContext, type SortEntry, type SortHeader } from './binderSort.ts';

// The part of a deck a card is in (no zone saved means the main deck)
export type DeckPart = 'command' | 'main' | 'side';
export function partOf(card: object): DeckPart {
  const { zone } = card as { zone?: string };
  return zone === 'command' || zone === 'side' ? zone : 'main';
}

// A shared deck or list card carries its type as "typeLine", but sorting and the bars look for it in the card's
// saved details ("extra"). Copy it there, so no card ends up under "Unknown". (Only the first face of a two-sided card.)
export function withType<T extends { typeLine?: string; extra?: Record<string, string> }>(card: T): T {
  const type = card.typeLine?.split('//')[0].trim();
  return !type || card.extra?.Type ? card : { ...card, extra: { ...card.extra, Type: type } };
}

// The bar a card goes under (null: no bar)
export function sharedDeckHeader(
  entry: SortEntry,
  options: { sort: BinderSort; headersOn: boolean; hasCommand: boolean; commandTitle: string; context?: SortContext },
): SortHeader | null {
  const { sort, headersOn, hasCommand, commandTitle, context } = options;
  const part = partOf(entry.card);
  if (part === 'command') return { id: 'part:command', kind: 'text', text: commandTitle };

  const group = headersOn ? headerFor(entry, sort, context) : null;
  if (group) return group;
  // No groups: only the cards right under the command zone need a label of their own
  return part === 'main' && hasCommand ? { id: 'part:deck', kind: 'text', text: 'Deck' } : null;
}
