/* =====================================================================
   COMBO CHECK (a Commander deck's two-card combos)
   The Power bracket window asks the server which two-card combos a deck
   has (the server asks Commander Spellbook, commanderspellbook.com, and
   remembers the answer for a few hours). Brackets 1 to 3 allow no
   two-card combos. Only card names are sent, nothing about the person.
   Needs a WUBRG'r account (the server does the asking), and the switch
   "Check decks for combos" in Settings (on unless turned off).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { apiRequest } from './api';
import { comboRequest } from './comboRequest';

// One two-card combo: the two card names, what it does, and its page on Commander Spellbook
export type Combo = { id: string; cards: string[]; produces: string[]; url: string };

// Ask for the deck's two-card combos (throws if the server or Commander Spellbook can't be reached)
export async function fetchCombos(cards: { name: string; zone?: string }[]): Promise<Combo[]> {
  const body = comboRequest(cards);
  if (body.cards.length === 0) return [];
  const reply = await apiRequest<{ combos: Combo[] }>('/combos', { method: 'POST', body });
  return Array.isArray(reply.combos) ? reply.combos : [];
}
