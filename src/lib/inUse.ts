/* =====================================================================
   IS SOMEBODY USING THE APP RIGHT NOW? (plain TypeScript)
   The app asks the server for news every couple of minutes. Doing that
   while nobody is looking keeps the database awake for nothing, and its
   awake time is limited each month. This small rule decides when to ask.
   ===================================================================== */

// How long without a tap, click or key press before the website counts as left alone (5 minutes)
export const LEFT_ALONE_MS = 5 * 60 * 1000;

// In use = the app can be seen AND was touched recently
export function isInUse(visible: boolean, lastTouched: number, now: number): boolean {
  return visible && now - lastTouched < LEFT_ALONE_MS;
}
