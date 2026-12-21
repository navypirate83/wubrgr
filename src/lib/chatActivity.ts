/* =====================================================================
   CHAT ACTIVITY: THE LIST'S PLAIN HELPERS (no React in here)
   The Admin page "Chat activity" shows the lines the chat door writes
   whenever a chat assistant looks at, changes or is refused something on
   the admin's own decks (and when they undo a change). This file holds the
   small pieces that page uses, kept apart so they can be checked on their own:
     - the four results and the words and filter chips for them
     - which lines a chip and a search box leave showing
     - the lines turned into plain text for the "Copy these lines" button
   ===================================================================== */

// One line as the server sends it (see GET /admin/chat-activity)
export type ActivityResult = 'looked' | 'changed' | 'refused' | 'undone';
export type ActivityLine = {
  id: string;
  at: string;        // when it happened (a date as text)
  madeBy: string;    // who: "Claude", "ChatGPT" or "you, in the app"
  ability: string;   // what was asked for ("add_deck_cards", "Undo", ...)
  deckName: string;  // the deck it touched (empty when it touched none)
  what: string;      // what happened, in a sentence
  result: ActivityResult;
};

// The word shown for each result (a coloured label is never the only clue)
export const RESULT_LABEL: Record<ActivityResult, string> = { looked: 'Looked', changed: 'Changed', refused: 'Refused', undone: 'Undone' };

// The chips above the list: "All", then one per result
export type ActivityFilter = 'all' | ActivityResult;
export const ACTIVITY_FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'looked', label: 'Looked' },
  { id: 'changed', label: 'Changed' },
  { id: 'refused', label: 'Refused' },
  { id: 'undone', label: 'Undone' },
];

// How many lines a chip would show (used for the number on the chip)
export function countFor(lines: ActivityLine[], filter: ActivityFilter): number {
  return filter === 'all' ? lines.length : lines.filter((l) => l.result === filter).length;
}

// The lines a chip and the search box leave showing. The search looks in the deck name, the ability, the
// sentence and who asked, ignoring capitals.
export function visibleLines(lines: ActivityLine[], filter: ActivityFilter, query: string): ActivityLine[] {
  const needle = query.trim().toLowerCase();
  return lines.filter((l) => {
    if (filter !== 'all' && l.result !== filter) return false;
    if (!needle) return true;
    return [l.deckName, l.ability, l.what, l.madeBy].some((part) => part.toLowerCase().includes(needle));
  });
}

// One line as plain text, for copying: "2026-12-21 14:02:31 UTC | Changed | Atraxa Counters | add_deck_cards | Claude | Sol Ring added."
// The time is always shown in UTC so a copied log reads the same wherever it is pasted.
export function lineToText(line: ActivityLine): string {
  const date = new Date(line.at);
  const when = Number.isNaN(date.getTime()) ? line.at : `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  return [when, RESULT_LABEL[line.result], line.deckName || '(no deck)', line.ability, line.madeBy || '(unknown)', line.what].join(' | ');
}

// Many lines as text, one per row, oldest first so a copied log reads top to bottom in time order
export function linesToText(lines: ActivityLine[]): string {
  return [...lines].reverse().map(lineToText).join('\n');
}
