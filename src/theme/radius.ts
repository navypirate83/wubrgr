/* =====================================================================
   HOW ROUND CORNERS ARE
   Five named roundnesses, so a corner is picked by what the thing is,
   not by a number typed on the spot. Using the same few makes every
   screen feel like part of the same app.
   - tiny:   tags, small badges, thin bars
   - small:  card pictures, small buttons, chips
   - medium: buttons, text boxes, boxes (this is the older RADIUS)
   - large:  panels, pop-ups, bottom sheets
   - pill:   pills and round buttons (a corner bigger than the box, so
             the ends are fully round)
   Use it like:  borderRadius: ROUND.medium
   (Corners that follow a picture's size, like a binder's cover, are
   worked out from the picture and stay as they are.)
   ===================================================================== */

import { RADIUS } from '@/theme/colors';

export const ROUND = {
  tiny: 4,
  small: 6,
  medium: RADIUS,
  large: 16,
  pill: 999,
} as const;
