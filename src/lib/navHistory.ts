/* =====================================================================
   THE TRAIL OF PAGES YOU'VE BEEN TO (for the back arrow)
   The back arrow in the header should work like a browser's Back
   button: it takes you to the page you were just on, and again, and
   again, back to the page you first opened the app on. The app's
   screens are in several separate stacks (each tab has its own), and
   none of them can see pages in the others, so they can't do that
   alone. This keeps ONE list of every page you visit, in order:
     - recordVisit: called (from the app's outermost frame, see
       app/_layout.tsx) every time the page changes, however you got
       there: a tab, the side menu, a button, a link
     - trailLength: how many pages are on the list (the website keeps one
       browser entry for each, see webBack.ts)
     - canGoBackInApp: is there an earlier page? (The arrow is grayed
       out when not: you're on the first page you opened.)
     - goBackInApp: go to the earlier page, and forget the one you left
   A page is remembered by its whole address, including what's after the
   "?" (which card the Card Finder shows, which page a binder is open
   at), so going back puts you exactly where you were.
   DESIGN RULE: Back also puts the screen back exactly as you left it
   (scrolled where you were, your search still typed). So each visit also
   notes WHICH screen it was (see screenSpot.ts), and Back uncovers that
   same screen again instead of opening a new copy.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { router } from 'expo-router';
import { navigationRef } from './navigationHandle';
import { spotIn, stepsTo, type NavState, type Spot } from './screenSpot';

// The most pages remembered (the oldest are forgotten after that)
const MAX_PAGES = 100;

// Pages you only pass through. They're replaced by the next page instead
// of being kept, so after logging in, Back goes to the page you were on
// before, not back to the log-in form.
const PASSING_THROUGH = ['/login'];

// The pages visited, oldest first. The last one is the page you're on.
// Each has its address and the "spot": which actual screen showed it.
type Visit = { href: string; spot: Spot };
let pages: Visit[] = [];

// The spot on show now (empty while the navigation isn't ready)
function currentSpot(): Spot {
  const handle = navigationRef();
  return handle?.isReady() ? spotIn(handle.getRootState() as NavState) : [];
}

// Set while the back arrow is moving you, to the page it's moving you to,
// so arriving there isn't added to the trail as a new visit
let returningTo: string | null = null;

// Who to tell when the trail changes (the header redraws its arrow)
const listeners = new Set<() => void>();
export function onHistoryChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function changed(): void {
  for (const listener of listeners) listener();
}

// The part of an address before any "?"
function pathOf(href: string): string {
  const mark = href.indexOf('?');
  return mark === -1 ? href : href.slice(0, mark);
}

// A page was arrived at (by any means)
export function recordVisit(href: string): void {
  // Arriving where the back arrow was taking us: the trail already ends
  // here (the page we left was taken off it), so nothing to add
  if (returningTo !== null) {
    const wanted = returningTo;
    returningTo = null;
    // (If we landed somewhere else, a redirect, the trail ends there. Either
    // way note the screen now showing it: it may be a new one.)
    pages[pages.length - 1] = { href, spot: currentSpot() };
    if (href !== wanted) changed();
    return;
  }
  const visit = { href, spot: currentSpot() };
  const last = pages[pages.length - 1];
  if (last?.href === href) { last.spot = visit.spot; return; }
  // Replace a page that was only passed through, otherwise add to the trail
  if (last !== undefined && PASSING_THROUGH.includes(pathOf(last.href))) pages[pages.length - 1] = visit;
  else pages.push(visit);
  if (pages.length > MAX_PAGES) pages = pages.slice(pages.length - MAX_PAGES);
  changed();
}

// How many pages are on the trail, counting the one you're on
export function trailLength(): number {
  return pages.length;
}

// Is there a page before this one?
export function canGoBackInApp(): boolean {
  return pages.length > 1;
}

// Go to the page before this one (does nothing on the first page)
export function goBackInApp(): void {
  if (pages.length < 2) return;
  pages.pop();
  const { href: target, spot } = pages[pages.length - 1];
  returningTo = target;
  // If for some reason we never arrive (nothing changed), don't let this
  // swallow the next real visit
  setTimeout(() => { if (returningTo === target) returningTo = null; }, 1500);
  changed();
  uncover(spot);
  // Then the address: this changes nothing on the screen just uncovered, except
  // its "?" parts (a binder's page, say). If that screen was closed, this opens
  // a new copy.
  router.navigate(target as never);
}

// Go back to the very screen that was left: close what's on top of it and switch
// to its tab, working from the outside in
function uncover(spot: Spot): void {
  const handle = navigationRef();
  if (!handle?.isReady()) return;
  for (const step of stepsTo(spot, handle.getRootState() as NavState) ?? []) handle.dispatch(step);
}

// The address to remember for a page: its path, plus its "?" parts,
// leaving out
//  - values that are already in the path (a binder's id appears in
//    "/binders/abc" and as the "id" setting: it would be written twice)
//  - "message": the note the Home page shows once ("You're logged out"),
//    which shouldn't come back every time you return to Home
export function hrefFor(pathname: string, params: Record<string, string | string[] | undefined>): string {
  const inPath = new Set(pathname.split('/').map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  }));
  const query = new URLSearchParams();
  for (const [key, raw] of Object.entries(params)) {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === undefined || value === '' || key === 'message' || inPath.has(value)) continue;
    query.set(key, value);
  }
  const text = query.toString();
  return text ? `${pathname}?${text}` : pathname;
}
