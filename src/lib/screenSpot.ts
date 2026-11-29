/* =====================================================================
   WHICH ACTUAL SCREEN YOU WERE ON (so Back can return to that very one)

   DESIGN RULE: Back puts the screen back exactly as it was left (how far
   down you'd scrolled, the search typed, the view picked). The app keeps
   the screens you've been on alive underneath the one you're looking at,
   so the way to keep that rule is to uncover the SAME screen again, not to
   open a new copy of the page (a new copy starts at the top, empty).

   The screens are held by "navigators": stacks (screens piled on each
   other) and tabs (side by side), one inside another. Each screen has its
   own unique "key". A "spot" is the list of those keys from the outermost
   navigator down to the screen on show.
     - spotIn: read the spot from the navigation's current state
     - stepsTo: what has to be done to get back to that spot
   Plain TypeScript with no React in it.
   ===================================================================== */

// The parts of the navigation's state that matter here
export type NavState = {
  key?: string;
  type?: string;
  index?: number;
  routes: { key?: string; name: string; state?: NavState }[];
};

// One navigator and the screen that was on show in it
export type SpotLevel = { navigator: string; route: string };
export type Spot = SpotLevel[];

// One instruction for one navigator: pop so many screens off a stack, or switch to a tab
export type Step =
  | { type: 'POP'; payload: { count: number }; target: string }
  | { type: 'JUMP_TO'; payload: { name: string }; target: string };

// The spot on show now (empty if the navigation isn't ready)
export function spotIn(state: NavState | undefined): Spot {
  const spot: Spot = [];
  let level = state;
  while (level?.key) {
    const route: NavState['routes'][number] | undefined = level.routes[level.index ?? level.routes.length - 1];
    if (!route?.key) break;
    spot.push({ navigator: level.key, route: route.key });
    level = route.state;
  }
  return spot;
}

// How to get from the current state back to a spot. Gives null when that
// screen no longer exists (it was closed), so a new copy has to be opened.
export function stepsTo(spot: Spot, state: NavState | undefined): Step[] | null {
  if (spot.length === 0) return null;
  const steps: Step[] = [];
  let level = state;
  for (const wanted of spot) {
    if (!level || level.key !== wanted.navigator) return null;
    const at = level.routes.findIndex((route) => route.key === wanted.route);
    if (at === -1) return null;
    const current = level.index ?? level.routes.length - 1;
    if (at !== current) {
      // A stack is gone back down by closing what's on top of the screen wanted
      if (level.type === 'stack') {
        if (at > current) return null;
        steps.push({ type: 'POP', payload: { count: current - at }, target: wanted.navigator });
      } else {
        steps.push({ type: 'JUMP_TO', payload: { name: level.routes[at].name }, target: wanted.navigator });
      }
    }
    level = level.routes[at].state;
  }
  return steps;
}
