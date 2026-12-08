/* =====================================================================
   WHICH OF MY THINGS ARE SHARED?
   A hook for screens that mark shared binders, lists or decks. It asks the
   server once each time the screen comes into view, draws again when the
   answer changes, and gives back a question: "is this one shared?"
   ===================================================================== */

import { useCallback, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { onSharesChange, refreshShares, sharesVersion, tokenOf, type ShareKind } from '@/lib/shares';

export function useShares(kind: ShareKind): (localId: string) => boolean {
  useSyncExternalStore(onSharesChange, sharesVersion, sharesVersion);
  useFocusEffect(useCallback(() => { void refreshShares(); }, []));
  return (localId) => tokenOf(kind, localId) !== undefined;
}
