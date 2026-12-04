/* =====================================================================
   A NOTICE ABOUT SYNCING THAT STAYS UNTIL IT IS DISMISSED
   Right after logging in the app sends this device's binders up and brings
   the account's down. If that doesn't finish, the person is already on the
   shelf by then, so a pop-up would be easy to miss or get in the way. This
   keeps the sentence instead, and the shelf shows it as a banner with
   "Try again" and a cross. Plain TypeScript with no React in it.
   ===================================================================== */

let notice: string | null = null;
const listeners = new Set<() => void>();

// The notice now (null: none)
export function syncNotice(): string | null {
  return notice;
}

// Show a notice (or clear it with null)
export function setSyncNotice(text: string | null): void {
  if (text === notice) return;
  notice = text;
  listeners.forEach((listener) => listener());
}

// Ask to be told when it changes (used with useSyncExternalStore)
export function onSyncNoticeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
