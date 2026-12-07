/* =====================================================================
   HOW A LIST'S NOTEBOOK LOOKS
   The same three things a binder's cover has: a color, a symbol and
   where the name is written (across the front, or up the left side).
   Only what differs from a plain black notebook is kept, so a list with
   no look chosen is saved exactly as lists always were.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { DEFAULT_COVER, cleanCover, isCoverSymbol, type NameLayout } from './binderStorage';

// "color" is the cover SYMBOL (the name binders use for it); "cover" is the cover color
export type ListLook = { color?: string | null; cover?: string; nameLayout?: NameLayout };

// Tidy a look read from the device or the account: anything plain or unreadable is left out.
// (The order of the three never changes, so the same look always reads the same.)
export function lookFields(source: ListLook): ListLook {
  const out: ListLook = {};
  if (isCoverSymbol(source.color)) out.color = source.color;
  const cover = cleanCover(source.cover);
  if (cover !== DEFAULT_COVER) out.cover = cover;
  if (source.nameLayout === 'spine') out.nameLayout = 'spine';
  return out;
}
