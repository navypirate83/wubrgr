// Tests for what the screens say about syncing with the account
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyPageKind, onSyncState, syncEnded, syncLabel, syncStarted, syncState } from './syncStatus.ts';

// A signed-in account that has never been loaded here, changed by each test
const fresh = { signedIn: true, loaded: false, running: false, failed: false };

test('an account that never loaded is never called empty', () => {
  assert.equal(emptyPageKind(fresh), 'loading');
  assert.equal(emptyPageKind({ ...fresh, running: true }), 'loading');
  assert.equal(emptyPageKind({ ...fresh, failed: true }), 'unreachable');
  // Trying again: loading, not the old failure
  assert.equal(emptyPageKind({ ...fresh, failed: true, running: true }), 'loading');
});

test('empty means empty once the account has loaded, or with nobody signed in', () => {
  assert.equal(emptyPageKind({ ...fresh, loaded: true, failed: true }), 'empty');
  assert.equal(emptyPageKind({ ...fresh, signedIn: false, failed: true }), 'empty');
});

test('"Synced" only after a sync that worked, with nothing waiting', () => {
  const ok = { loaded: true, running: false, failed: false, waiting: false };
  assert.equal(syncLabel(ok), 'Synced');
  assert.equal(syncLabel({ ...ok, running: true }), 'Synced');
  assert.equal(syncLabel({ ...ok, failed: true }), "Couldn't sync");
  assert.equal(syncLabel({ ...ok, failed: true, waiting: true }), 'Changes waiting to sync');
  assert.equal(syncLabel({ ...ok, loaded: false }), 'Loading your account…');
  assert.equal(syncLabel({ ...ok, loaded: false, failed: true }), "Couldn't sync");
  assert.equal(syncLabel({ ...ok, loaded: false, failed: true, running: true }), 'Loading your account…');
});

test('listeners hear each start and end, and a failure belongs to one account', () => {
  let heard = 0;
  const stop = onSyncState(() => { heard++; });
  syncStarted();
  assert.equal(syncState().running, true);
  syncEnded('me', true);
  assert.deepEqual(syncState(), { running: false, failedFor: 'me' });
  syncStarted();
  syncEnded('me', false);
  assert.equal(syncState().failedFor, null);
  stop();
  syncStarted();
  assert.equal(heard, 4);
});
