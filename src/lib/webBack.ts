/* =====================================================================
   THE BROWSER'S BACK BUTTON (AND A PHONE'S BACK SWIPE) = THE BACK ARROW
   On the website, and in the app installed from the browser, a Back press
   or back swipe moves through the browser's own list of "entries". It
   leaves the app when that list runs out.
   So the app takes charge of the list:
     - It holds one entry for each step the back arrow can take, plus a
       spare for the first page. Moving between pages never adds or removes
       entries by itself (the router is only allowed to change the address
       shown on the entry you're on).
     - Each back press or swipe uses up one entry, and does exactly what
       tapping the back arrow does (goBackInApp).
     - Entries are only added while you are tapping or typing. Phone
       browsers skip entries a page adds on its own (so a page can't trap
       you), which is why adding one in answer to a swipe doesn't work.
   On the first page you opened, the first swipe does nothing and the next
   one leaves the app, as the browser insists. Forward goes nowhere, the
   same as the app, which has no forward arrow.
   Does nothing in the phone app, where Android's own Back is handled by
   the screens (see app/_layout.tsx).
   Plain TypeScript with no React in it.
   ===================================================================== */

import { Platform } from 'react-native';
import { canGoBackInApp, goBackInApp, trailLength } from './navHistory';
import { entriesToAdd, positionOf, tagged } from './backEntries';

let installed = false;
// Tells this loading of the page apart from earlier ones (a reload starts the counting again)
const load = String(Date.now());
// How many of our entries are behind the one the browser is on
let depth = 0;
// Set while we move through the list ourselves, so that move isn't taken for a swipe
let trimming = false;
// The address of the page showing (older entries have older addresses on them)
let address = '';
// The browser's own functions, kept before ours are put in front of them
let push: History['pushState'];
let replace: History['replaceState'];
let go: History['go'];

// Is someone tapping or typing right now? (Browsers that can't say are given the benefit of the doubt.)
function tapping(): boolean {
  return (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? true;
}

// Make the browser's list match the back arrow: add entries (only during a tap),
// or drop spare ones left behind by the arrow itself
export function armBackSwipe(): void {
  if (Platform.OS !== 'web' || !installed || trimming) return;
  const missing = entriesToAdd(depth, trailLength());
  if (missing > 0 && tapping()) {
    for (let i = 0; i < missing; i++) {
      depth += 1;
      push(tagged(window.history.state, load, depth), '', address);
    }
  } else if (missing < 0) {
    trimming = true;
    address = window.location.href;
    depth += missing;
    go(missing);
  }
}

// Start looking after the browser's list (once)
export function installBackSwipe(): void {
  if (Platform.OS !== 'web' || installed || typeof window === 'undefined') return;
  installed = true;
  push = window.history.pushState.bind(window.history);
  replace = window.history.replaceState.bind(window.history);
  go = window.history.go.bind(window.history);
  address = window.location.href;
  replace(tagged(window.history.state, load, 0), '', address);

  // The router wants to add and remove entries as screens come and go. It may only
  // rewrite the entry we're on (so the address shown is still right).
  const rewrite: History['replaceState'] = (state, unused, url) => {
    replace(tagged(state, load, depth), unused, url);
    address = window.location.href;
  };
  window.history.replaceState = rewrite;
  window.history.pushState = rewrite;
  window.history.go = () => { /* our entries stay put */ };
  window.history.back = () => { if (canGoBackInApp()) goBackInApp(); };

  // "capture" so this hears the back swipe before the router does, and can keep it from acting on it
  window.addEventListener('popstate', (event) => {
    const landed = positionOf(event.state, load);
    if (landed === null) return;   // an entry from before a reload: leave it to the browser and the router
    event.stopImmediatePropagation();
    // Our own tidying up, or Forward: stay on the page showing, with its right address
    if (trimming || landed >= depth) {
      trimming = false;
      depth = landed;
      replace(tagged(event.state, load, depth), '', address);
      return;
    }
    depth = landed;
    if (canGoBackInApp()) goBackInApp();   // the same as the back arrow
    else {                                 // the arrow is greyed out: stay on this page
      replace(tagged(event.state, load, depth), '', address);
      armBackSwipe();
    }
  }, true);

  // Each tap or key press is a chance to add any missing entries (a moment later,
  // once the page it opened has been noted)
  const afterTap = () => { setTimeout(armBackSwipe, 400); };
  window.addEventListener('pointerup', afterTap, true);
  window.addEventListener('keyup', afterTap, true);
  setTimeout(armBackSwipe, 0);
}
