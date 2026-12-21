/* =====================================================================
   WHICH HELP TOPIC GOES WITH WHICH SCREEN
   On a phone the Help button is in the bottom tab bar, the same on every
   screen. When it's tapped it opens the Help page at the topic for the
   screen you're on (The Shelf's pages open "my-binders", an open binder
   opens "binder", and so on). This works the topic out from the screen's
   address. A screen with no topic of its own (Home) gives
   undefined, which opens Help at its top.
   Plain TypeScript with no React in it, so it can be tested on its own.
   ===================================================================== */

// The topic for the screen at this address (like "/binders/abc123"), or undefined for none
export function helpTopicFor(pathname: string): string | undefined {
  const path = pathname.replace(/\/+$/, '');
  if (path === '/search') return 'finder';
  if (path === '/scan') return 'my-binders-scan';
  if (path === '/settings') return 'settings';
  if (path === '/admin') return 'admin';
  if (path === '/health') return 'admin-health';
  if (path === '/activity') return 'admin-activity';
  // The shelf's own pages: binders, lists, decks and PRISM
  if (path === '/binders' || path === '/binders/lists' || path === '/binders/decks' || path === '/binders/prism') return 'my-binders';
  if (/^\/binders\/list\/[^/]+$/.test(path)) return 'my-binders-lists';
  if (/^\/binders\/deck\/[^/]+$/.test(path)) return 'my-binders-decks';
  if (/^\/binders\/prismset\/[^/]+$/.test(path)) return 'prism';
  // Anything else under /binders is one open binder
  if (/^\/binders\/[^/]+$/.test(path)) return 'binder';
  return undefined;
}
