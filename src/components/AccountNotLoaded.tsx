/* =====================================================================
   "YOUR ACCOUNT ISN'T HERE YET"
   What the Shelf, Lists and Decks pages show instead of their empty page
   while a signed-in account has never been loaded on this device:
   "Loading your account…", or "Couldn't reach your account" with a
   "Try again" button. It uses the shared panel (EmptyState.tsx).
   ===================================================================== */

import EmptyState from '@/components/EmptyState';
import { syncQuietly } from '@/lib/serverSync';

export default function AccountNotLoaded({ kind }: { kind: 'loading' | 'unreachable' }) {
  const failed = kind === 'unreachable';
  return failed ? (
    <EmptyState
      error icon="cloud-offline-outline" title="Couldn't reach your account"
      text="Your binders, lists and decks are safe in your account. Check your internet connection, then try again."
      actionLabel="Try again" actionIcon="refresh" onAction={() => { void syncQuietly(); }}
    />
  ) : (
    <EmptyState loading title="Loading your account…" text="Bringing your binders, lists and decks to this device. This can take a minute." />
  );
}
