/* =====================================================================
   WHERE YOU WERE IN THE SHELF
   The shelf has three sections: Binders, Lists and Decks (and a fourth, PRISM,
   for accounts that have the PRISM right). Each page you
   open inside it is remembered, so coming back puts you where you left
   off instead of at the top:
   - the Binders / Lists / Decks buttons (in the header on a phone, in the
     side menu on a wide screen) go to the last place in THAT section: if
     you were inside the Colorless binder, then went to Lists and back, the
     Binders button opens Colorless again (not the shelf of binders)
   - the Shelf button (the tab along the bottom, or "The Shelf" in the side
     menu) goes to the last place in the shelf at all, whichever section,
     so after a trip to Settings or the Card Finder you're back at it. The
     exception is when you're ALREADY inside a binder, list or deck: then
     the Shelf button, and the button for that same section, go to that
     section's main page (shelfRootHref below). This holds for the bottom
     tab on a phone, the header buttons, and the side menu
   - an opened binder also remembers which page it was on
   A binder, list or deck that has been deleted since is forgotten: its button
   goes to the section's first page instead.
   It's remembered while the app is open (not after it's closed).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { findBinder } from './binderStorage';
import { findList } from './listStorage';
import { findDeck } from './deckStorage';
import { findPrismSet } from './prismStorage';

export type ShelfSection = 'binders' | 'lists' | 'decks' | 'prism';

// Each section's first page
const FIRST_PAGE: Record<ShelfSection, string> = {
  binders: '/binders',
  lists: '/binders/lists',
  decks: '/binders/decks',
  prism: '/binders/prism',
};

// The last place in each section, and which section was the last one in
const lastIn: Record<ShelfSection, string> = { ...FIRST_PAGE };
let lastSection: ShelfSection = 'binders';

// Which section an address is in, if it's in the shelf at all
function sectionOf(pathname: string): ShelfSection | null {
  const path = pathname.replace(/\/+$/, '');
  if (path === '/binders') return 'binders';
  if (path === '/binders/lists' || /^\/binders\/list\/[^/]+$/.test(path)) return 'lists';
  // (A deck's stats screen belongs to the Decks section too)
  if (path === '/binders/decks' || /^\/binders\/deck\/[^/]+$/.test(path) || /^\/binders\/deckstats\/[^/]+$/.test(path)) return 'decks';
  if (path === '/binders/prism' || /^\/binders\/prismset\/[^/]+$/.test(path)) return 'prism';
  if (/^\/binders\/[^/]+$/.test(path)) return 'binders';   // one binder
  return null;
}

// Note where the person is. Called with the address every time it changes;
// anything outside the shelf (Settings, the Card Finder...) is ignored.
export function rememberShelfPlace(pathname: string): void {
  const section = sectionOf(pathname);
  if (!section) return;
  // A deck's stats screen is remembered as the deck itself, so the Decks button brings you back to the deck, not the stats
  lastIn[section] = pathname.replace(/\/+$/, '').replace(/^\/binders\/deckstats\//, '/binders/deck/');
  lastSection = section;
}

// Is the remembered place still there? (A deleted binder or list isn't.)
function stillThere(href: string): boolean {
  const binder = /^\/binders\/([^/]+)$/.exec(href)?.[1];
  if (binder && !['lists', 'decks', 'prism'].includes(binder)) return findBinder(binder) !== undefined;
  const list = /^\/binders\/list\/([^/]+)$/.exec(href)?.[1];
  if (list) return findList(list) !== undefined;
  const deck = /^\/binders\/deck\/([^/]+)$/.exec(href)?.[1];
  if (deck) return findDeck(deck) !== undefined;
  const prismSet = /^\/binders\/prismset\/([^/]+)$/.exec(href)?.[1];
  if (prismSet) return findPrismSet(decodeURIComponent(prismSet)) !== undefined;
  return true;
}

// Where a section's button should go: the last place in it
export function sectionHref(section: ShelfSection): string {
  return stillThere(lastIn[section]) ? lastIn[section] : FIRST_PAGE[section];
}

// Where the Shelf button should go: the last place in the whole shelf
export function shelfHref(): string {
  return sectionHref(lastSection);
}

// If this address is inside the shelf, the main page of the section it's in
// (the shelf of binders, the lists page, or the decks page); otherwise
// null. The bottom Shelf tab on a phone uses it: pressed while you're inside
// a binder or list, it goes up to the main page; when you're already on the
// main page it stays there.
export function shelfRootHref(pathname: string): string | null {
  // On a deck's stats screen, "up" is the deck you came from
  const statsOf = /^\/binders\/deckstats\/([^/]+)\/*$/.exec(pathname)?.[1];
  if (statsOf) return `/binders/deck/${statsOf}`;
  const section = sectionOf(pathname);
  return section ? FIRST_PAGE[section] : null;
}
