/* =====================================================================
   PICKING MODE FOR THE SHELF'S PAGES (Binders, Lists and Decks)
   A page is "picking" when something is picked, or when the Select button
   was tapped and nothing is picked yet (the circles show, waiting for the
   first tap). While picking, a tap picks or un-picks instead of opening,
   the bar floats over the top, and the red + is hidden.
   - The Select button starts picking with nothing picked.
   - The first thing picked (a tap, a hold, Ctrl+click) takes over: from then on the picks themselves
     say we are picking, so un-picking the last one ends picking by itself.
   - stop() drops every pick and ends picking (the Done button, and Esc on a computer).
   ===================================================================== */

import { useEffect, useState } from 'react';

export function useShelfPicking(selected: string[], setSelected: (ids: string[]) => void) {
  const [selecting, setSelecting] = useState(false);
  // As soon as something is picked, the picks carry the mode
  useEffect(() => {
    if (selecting && selected.length > 0) setSelecting(false);
  }, [selecting, selected.length]);
  return {
    // Picking now?
    picking: selecting || selected.length > 0,
    // The Select button: begin picking, or (tapped again) stop
    toggle: () => { if (selecting || selected.length > 0) { setSelected([]); setSelecting(false); } else setSelecting(true); },
    // Drop every pick and stop
    stop: () => { setSelected([]); setSelecting(false); },
  };
}
