/* =====================================================================
   HOW IS SYNCING GOING? (for a screen)
   A hook that gives what is known about the signed-in account (loaded
   here? syncing now? did the last sync fail?) and draws the screen again
   whenever that changes. See lib/syncStatus.ts.
   ===================================================================== */

import { useSyncExternalStore } from 'react';
import { accountLoaded } from '@/lib/serverSync';
import { getServerUser, isServerSignedIn } from '@/lib/session';
import { onSyncState, syncState } from '@/lib/syncStatus';

export function useSyncStatus() {
  // Follow the sync's state, kept outside React
  const { running, failedFor } = useSyncExternalStore(onSyncState, syncState, syncState);
  return {
    signedIn: isServerSignedIn(),
    // Has this account been brought down to this device at least once?
    loaded: accountLoaded(),
    running,
    // Only this account's failure counts (not one from before switching accounts)
    failed: failedFor !== null && failedFor === getServerUser()?.id,
  };
}
