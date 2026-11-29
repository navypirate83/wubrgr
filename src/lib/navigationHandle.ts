/* =====================================================================
   A HANDLE ON THE APP'S NAVIGATION
   The trail of visited pages (navHistory.ts) is plain code, outside any
   screen, but it needs to see which screen is showing and to uncover an
   earlier one. The app's outermost frame (app/_layout.tsx) puts the
   navigation's "handle" here for it.
   Plain TypeScript with no React in it.
   ===================================================================== */

// Only the parts of the handle that are used
export type NavigationHandle = {
  isReady: () => boolean;
  getRootState: () => unknown;
  dispatch: (action: never) => void;
};

let handle: NavigationHandle | null = null;

export function setNavigationHandle(next: unknown): void {
  handle = next as NavigationHandle;
}

export function navigationRef(): (Omit<NavigationHandle, 'dispatch'> & { dispatch: (action: object) => void }) | null {
  return handle as never;
}
