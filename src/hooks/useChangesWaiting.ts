/* =====================================================================
   "ARE CHANGES WAITING TO BE SENT?"
   A small "hook" (a reusable piece of React behavior) that says whether
   anything on this device has changed since it was last sent to the
   account. It looks again every 3 seconds, so a screen showing it (the
   side menu's Sync line, a deck's check mark) updates by itself, without
   waiting for something else to redraw it. Looking needs no internet.
   Only checks while logged in to the account; otherwise it says false.
   ===================================================================== */

import { useEffect, useState } from 'react';
import { changedSinceSync } from '@/lib/serverSync';
import { useAccount } from '@/hooks/useAccount';

export function useChangesWaiting(): boolean {
  const { serverSignedIn } = useAccount();
  const [waiting, setWaiting] = useState(() => serverSignedIn && changedSinceSync());

  useEffect(() => {
    if (!serverSignedIn) { setWaiting(false); return; }
    const check = () => setWaiting(changedSinceSync());
    check();
    const timer = setInterval(check, 3000);
    return () => clearInterval(timer);
  }, [serverSignedIn]);

  return waiting;
}
