/* =====================================================================
   THE APP'S TEXT SIZES
   Five named sizes, so a piece of text is sized by WHAT IT IS, not by a
   number picked on the spot. Using the same few sizes everywhere makes
   every screen feel like part of the same app.
   - title:   page titles and big numbers
   - heading: panel and section titles
   - body:    normal reading text, buttons, card names
   - small:   hints, second lines, set and price lines
   - caption: tiny labels, badges and counts
   Use it like:  fontSize: FONT.body
   (Sizes that scale with a picture, like the label on a binder's spine,
   are worked out from the picture's size and stay as they are.)
   ===================================================================== */

export const FONT = {
  title: 26,
  heading: 20,
  body: 16,
  small: 14,
  caption: 12,
} as const;
