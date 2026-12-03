/* =====================================================================
   NOT SENDING REQUESTS TOO FAST
   The server only answers so many requests a minute from one person
   (100). Sending a big collection for the first time (each binder takes
   about 3 requests) can go over that and get refused. So the sync asks
   this "pacer" before every request: it says how long to wait, if the
   last minute already held its share, and the sync waits that long.
   Plain TypeScript with no React in it.
   ===================================================================== */

// How long to wait (in milliseconds) before sending one more request.
// "sentAt" holds the times of the requests already sent (oldest first),
// "max" is how many are allowed inside any "windowMs" stretch of time.
// Gives 0 when a request may go right now.
export function waitNeeded(sentAt: number[], now: number, max: number, windowMs: number): number {
  // Only the requests still inside the window count
  const recent = sentAt.filter((time) => now - time < windowMs);
  if (recent.length < max) return 0;
  // The request that has to leave the window first, so there is room for a new one
  const mustExpire = recent[recent.length - max];
  return Math.max(0, mustExpire + windowMs - now);
}

// A pacer that remembers the times itself. "turn()" resolves when it is
// fine to send the next request (and counts that request).
export function makePacer(max: number, windowMs: number, sleep: (ms: number) => Promise<void>, clock: () => number = Date.now) {
  const sentAt: number[] = [];
  return {
    async turn(): Promise<void> {
      for (;;) {
        const now = clock();
        // Forget the times that have left the window
        while (sentAt.length > 0 && now - sentAt[0] >= windowMs) sentAt.shift();
        const wait = waitNeeded(sentAt, now, max, windowMs);
        if (wait <= 0) break;
        await sleep(wait);
      }
      sentAt.push(clock());
    },
  };
}
