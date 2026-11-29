/* =====================================================================
   THE SUMS BEHIND THE BROWSER'S BACK (see webBack.ts)
   The app keeps one browser "entry" for each page on the back arrow's
   trail. Each entry carries a label in its saved details: which loading
   of the page made it, and how far up the pile it is.
   Plain TypeScript with no React in it.
   ===================================================================== */

// The most entries kept
const MOST = 50;

// The two labels written on an entry
const LOAD = '__wubrgrLoad';
const DEPTH = '__wubrgrDepth';

// How many entries to add (or, if below zero, to drop): one for each page on
// the trail, which is one for each step back plus a spare for the first page
export function entriesToAdd(depth: number, trail: number): number {
  return Math.min(Math.max(trail, 1), MOST) - depth;
}

// An entry's saved details (the router's are kept) with our labels on them
export function tagged(state: unknown, load: string, depth: number): Record<string, unknown> {
  return { ...(state && typeof state === 'object' ? state : {}), [LOAD]: load, [DEPTH]: depth };
}

// How far up the pile an entry is, or null if this loading of the page didn't make it
export function positionOf(state: unknown, load: string): number | null {
  const saved = state as Record<string, unknown> | null;
  if (!saved || saved[LOAD] !== load || typeof saved[DEPTH] !== 'number') return null;
  return saved[DEPTH] as number;
}
