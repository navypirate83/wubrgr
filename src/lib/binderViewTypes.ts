/* =====================================================================
   THE WAYS TO LOOK AT A BINDER OR A LIST
   - "list": one line per card (picture, name, set, copies, price)
   - "grid": card pictures side by side
   Just the names and the check, kept apart so settings.ts and
   binderView.ts can both use them. A binder starts as a grid.
   Plain TypeScript with no React in it.
   ===================================================================== */

export type BinderViewMode = 'list' | 'grid';
// A set's page in the Card Finder has one more: "checklist", a grid with the cards you don't own grayed out (see setView.ts)
export type ViewMode = BinderViewMode | 'checklist';
export const DEFAULT_BINDER_VIEW: BinderViewMode = 'grid';

// HOW MANY CARDS ACROSS THE GRID: a phone-sized window shows 1 to 6, a wide one 2 to 12. Each starts at "usual".
// The storage names are where this device keeps them (they are also saved with the account: see settings.ts).
export const ACROSS_KEYS = { phone: 'cardsAcrossPhone', wide: 'cardsAcrossWide' } as const;
export const ACROSS_RANGE = { phone: { min: 1, max: 6, usual: 3 }, wide: { min: 2, max: 12, usual: 6 } } as const;
// A saved number (text or number) as a whole number inside the range for that size of window (the usual one if it isn't a number)
export function cleanAcross(size: 'phone' | 'wide', value: unknown): number {
  const { min, max, usual } = ACROSS_RANGE[size];
  const number = typeof value === 'string' && value !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isInteger(number) ? Math.min(max, Math.max(min, number)) : usual;
}

// Keep only a real view name. Anything else becomes the grid, including "binder" (the old
// pages-of-pockets view, which an account or an older app may still have saved).
export function cleanBinderView(value: unknown): BinderViewMode {
  return value === 'list' ? 'list' : DEFAULT_BINDER_VIEW;
}

// A card LIST (not a binder) has the same two views, but starts as the list.
export type ListViewMode = 'list' | 'grid';
export const DEFAULT_LIST_VIEW: ListViewMode = 'list';
export function cleanListView(value: unknown): ListViewMode {
  return value === 'grid' ? 'grid' : DEFAULT_LIST_VIEW;
}
