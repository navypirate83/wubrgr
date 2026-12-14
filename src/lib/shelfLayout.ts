/* =====================================================================
   HOW THE SHELF IS LAID OUT (binders and list notebooks)
   Both pages show their covers in a centred grid of the same size, so
   switching between them feels like one shelf.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { PAGE_WIDTHS } from '@/theme/colors';

// The shelf is never wider than this (points), even on a big screen (the "wide" page width)
export const SHELF_MAX_WIDTH = PAGE_WIDTHS.wide;
// The space around the edge of the shelf (points)
export const SHELF_PADDING = 16;

// How long (milliseconds) a finger or the mouse button is held on a binder or notebook to pick it.
// One number for both, so a mouse and a finger behave the same.
export const HOLD_TO_PICK_MS = 150;

// How wide each cover is, and the space between them across and down (points). Smaller on phones,
// so three fit across, and bigger on wider screens (like the original website).
export function shelfSizes(screenWidth: number): { tile: number; gapX: number; gapY: number } {
  if (screenWidth <= 560) return { tile: 100, gapX: 14, gapY: 22 };
  if (screenWidth <= 900) return { tile: 130, gapX: 28, gapY: 28 };
  return { tile: 150, gapX: 40, gapY: 32 };
}
