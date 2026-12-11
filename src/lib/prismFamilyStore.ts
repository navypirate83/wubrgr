/* =====================================================================
   PRISM COMMANDER FAMILIES: THE ANSWERS (saved on this device)
   Remembers whether you said "share one copy" or "keep separate copies" for
   each commander in each PRISM set (see prismFamily.ts for what that means).
   "Keep separate copies" also pins the commander in each of its decks, so
   every deck gets its own copy. The answers are kept on this device only.
   Plain TypeScript with no React in it.
   ===================================================================== */

import type { Deck } from './deckStorage';
import { alreadyPinned, commanderGroups, type CommanderGroup, type FamilyAnswer } from './prismFamily';
import { setPin, type PrismSet } from './prismStorage';
import { storageGet, storageSet } from './storage';

// The name the answers are saved under (all sets together: set id, then commander name)
const KEY = 'prismFamilies';

type Answers = Record<string, Record<string, FamilyAnswer>>;

// Everything answered so far (nothing if there's nothing, or it can't be read)
function loadAnswers(): Answers {
  try {
    const saved = JSON.parse(storageGet(KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

// The answer given for this commander in this set, or undefined if none yet
export function familyAnswer(setId: string, key: string): FamilyAnswer | undefined {
  const answer = loadAnswers()[setId]?.[key];
  return answer === 'shared' || answer === 'separate' ? answer : undefined;
}

// Remember an answer. "separate" also pins the commander in each of its decks
// (no printing named, so every printing of it stays with that deck).
export function answerFamily(set: PrismSet, group: CommanderGroup, answer: FamilyAnswer): void {
  const all = loadAnswers();
  all[set.id] = { ...(all[set.id] ?? {}), [group.key]: answer };
  storageSet(KEY, JSON.stringify(all));
  if (answer === 'separate') {
    for (const deckId of group.deckIds) setPin(set.id, deckId, group.key, {});
  }
}

// The commanders still waiting for an answer (and not already pinned by hand)
export function pendingSuggestions(set: PrismSet, decks: Deck[]): CommanderGroup[] {
  return commanderGroups(set, decks).filter((g) => familyAnswer(set.id, g.key) === undefined && !alreadyPinned(set, g));
}

// The commanders answered "share one copy" (and still leading two or more decks)
export function sharedFamilies(set: PrismSet, decks: Deck[]): CommanderGroup[] {
  return commanderGroups(set, decks).filter((g) => familyAnswer(set.id, g.key) === 'shared' && !alreadyPinned(set, g));
}
