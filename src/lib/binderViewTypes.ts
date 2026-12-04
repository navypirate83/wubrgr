/* =====================================================================
   THE THREE WAYS TO LOOK AT A BINDER
   - "list":   one line per card (picture, name, set, copies, price)
   - "grid":   card pictures side by side
   - "binder": the pages of pockets, like a real binder
   Just the names and the check, kept apart so settings.ts and
   binderView.ts can both use them. Binder is what you get to start with.
   Plain TypeScript with no React in it.
   ===================================================================== */

export type BinderViewMode = 'list' | 'grid' | 'binder';
// A set's page in the Card Finder has one more: "checklist", a grid with the cards you don't own grayed out (see setView.ts)
export type ViewMode = BinderViewMode | 'checklist';
export const DEFAULT_BINDER_VIEW: BinderViewMode = 'binder';

// HOW MANY CARDS ACROSS THE GRID: a phone-sized window shows 1 to 4, a wide one 2 to 12. Each starts at "usual".
// The storage names are where this device keeps them (they are also saved with the account: see settings.ts).
export const ACROSS_KEYS = { phone: 'cardsAcrossPhone', wide: 'cardsAcrossWide' } as const;
export const ACROSS_RANGE = { phone: { min: 1, max: 4, usual: 3 }, wide: { min: 2, max: 12, usual: 6 } } as const;
// A saved number (text or number) as a whole number inside the range for that size of window (the usual one if it isn't a number)
export function cleanAcross(size: 'phone' | 'wide', value: unknown): number {
  const { min, max, usual } = ACROSS_RANGE[size];
  const number = typeof value === 'string' && value !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isInteger(number) ? Math.min(max, Math.max(min, number)) : usual;
}

// Keep only a real view name (anything else becomes the default)
export function cleanBinderView(value: unknown): BinderViewMode {
  return value === 'list' || value === 'grid' || value === 'binder' ? value : DEFAULT_BINDER_VIEW;
}

// A card LIST (not a binder) can be shown as a list or a grid, but has no
// pockets, so no Binder view. It starts as the list.
export type ListViewMode = 'list' | 'grid';
export const DEFAULT_LIST_VIEW: ListViewMode = 'list';
export function cleanListView(value: unknown): ListViewMode {
  return value === 'grid' ? 'grid' : DEFAULT_LIST_VIEW;
}
