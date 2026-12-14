/* =====================================================================
   THE POP-UP KIT
   Things every pop-up shares, so they can't drift apart: the dimming
   behind a window or sheet. (The X that closes a pop-up is CloseX.tsx;
   the corners are ROUND.large in radius.ts; the shadow and border come
   from the theme's colors.)
   ===================================================================== */

export const POPUP = {
  // The see-through black laid over the screen behind a pop-up (55% black)
  dim: 'rgba(0, 0, 0, 0.55)',
} as const;
