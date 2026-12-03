/* =====================================================================
   TESTS FOR THE REQUEST PACER (lib/requestPacer.ts)
   Checks that requests go straight away while there is room in the
   minute, and wait the right time once the minute is full.
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { makePacer, waitNeeded } from './requestPacer.ts';

test('requests go at once while the minute has room', () => {
  assert.equal(waitNeeded([], 1000, 3, 60000), 0);
  assert.equal(waitNeeded([100, 200], 1000, 3, 60000), 0);
});

test('a full minute waits until the oldest request leaves it', () => {
  // 3 allowed a minute, 3 already sent at 0, 10 and 20 seconds; now it is 30 seconds
  assert.equal(waitNeeded([0, 10000, 20000], 30000, 3, 60000), 30000);
});

test('requests older than the window no longer count', () => {
  assert.equal(waitNeeded([0, 1000, 2000], 70000, 3, 60000), 0);
});

test('the pacer makes a fourth request wait for the first to expire', async () => {
  let now = 0;
  const waits: number[] = [];
  const pacer = makePacer(3, 60000, async (ms) => { waits.push(ms); now += ms; }, () => now);
  await pacer.turn();
  now += 1000;
  await pacer.turn();
  now += 1000;
  await pacer.turn();
  now += 1000;
  await pacer.turn();
  // The first request was at 0, so the fourth (at 3000) waits until 60000
  assert.deepEqual(waits, [57000]);
});
