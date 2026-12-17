// Tests for the "is somebody using the app?" rule (see inUse.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInUse, LEFT_ALONE_MS } from './inUse.ts';

// Seen and recently touched is the only case that counts
test('in use only when visible and touched recently', () => {
  assert.equal(isInUse(true, 1000, 1000), true);
  assert.equal(isInUse(true, 0, LEFT_ALONE_MS - 1), true);
  assert.equal(isInUse(true, 0, LEFT_ALONE_MS), false);
  assert.equal(isInUse(false, 1000, 1000), false);
});
