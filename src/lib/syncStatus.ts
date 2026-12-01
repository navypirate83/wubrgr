/* =====================================================================
   HOW DID THE LAST SYNC WITH THE ACCOUNT GO?
   serverSync.ts says here when a sync starts and how it ends, and the
   screens listen, so that an empty shelf after a failed load says
   "Couldn't reach your account" and never "Your shelf is empty".
   Plain TypeScript with no React in it.
   ===================================================================== */

// Whether a sync is running now, and which account's last sync failed (if any)
export type SyncState = { running: boolean; failedFor: string | null };

// The current answer, and the screens listening for changes to it
let state: SyncState = { running: false, failedFor: null };
const listeners = new Set<() => void>();

// Keep a new answer and tell everyone listening
function set(next: SyncState): void {
  state = next;
  for (const listener of listeners) listener();
}

// A sync has started (what happened last time is kept until this one ends)
export function syncStarted(): void {
  set({ ...state, running: true });
}

// A sync has ended: "failed" says whether it went wrong, for this account
export function syncEnded(account: string, failed: boolean): void {
  set({ running: false, failedFor: failed ? account : null });
}

// The current answer (the same object until something changes)
export function syncState(): SyncState {
  return state;
}

// Start listening. Returns a function that stops listening again.
export function onSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/* ---------- what the screens show ---------- */

// What a screen knows about the signed-in account: "loaded" means the
// account has been brought down to this device at least once; "failed"
// that the last sync went wrong; "waiting" that changes made here haven't
// been sent yet
export type AccountFacts = { signedIn: boolean; loaded: boolean; running: boolean; failed: boolean };

// What a page with nothing to show should say:
// "empty": there really is nothing (or nobody is signed in)
// "loading": the account is still on its way
// "unreachable": it couldn't be loaded
export function emptyPageKind({ signedIn, loaded, running, failed }: AccountFacts): 'empty' | 'loading' | 'unreachable' {
  if (!signedIn || loaded) return 'empty';
  return failed && !running ? 'unreachable' : 'loading';
}

// The line under your name in the side menu. "Synced" only when a sync has
// really worked and nothing is waiting.
export function syncLabel({ loaded, running, failed, waiting }: Omit<AccountFacts, 'signedIn'> & { waiting: boolean }): string {
  if (running && !loaded) return 'Loading your account…';
  if (waiting) return 'Changes waiting to sync';
  if (failed) return "Couldn't sync";
  return loaded ? 'Synced' : 'Loading your account…';
}
