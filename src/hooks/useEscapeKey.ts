/* =====================================================================
   THE ESCAPE KEY
   A small "hook" (a reusable piece of React behavior) that runs a
   function when the Esc key is pressed, but only while "active" is true.
   The shelf pages and the card lists use it so Esc drops whatever is
   picked (binders, lists, decks or cards), the same everywhere.
   On a phone there is no keyboard, so there it does nothing.
   ===================================================================== */

import { useEffect, useRef } from 'react';

export function useEscapeKey(active: boolean, onEscape: () => void) {
  // Keep the newest function in a ref (a box that survives redraws), so the
  // listener below always calls the latest version without being removed and
  // added again on every redraw
  const latest = useRef(onEscape);
  latest.current = onEscape;

  useEffect(() => {
    // Only on a web page, and only while something is picked
    if (!active || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latest.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active]);
}
