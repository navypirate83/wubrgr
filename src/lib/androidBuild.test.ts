/* =====================================================================
   TESTS: IS THERE A NEWER ANDROID APP?
   Run with:  node --test src/lib/androidBuild.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isNewer, readLatest } from './androidBuild.ts';

// Only a later build date counts as newer: the same build, or an odd file, says nothing
test('a newer Android build', () => {
  const mine = '2026-12-08T10:00:00Z';
  assert.equal(isNewer(readLatest({ built: '2026-12-09T10:00:00Z', megabytes: 300 }), mine), true);
  assert.equal(isNewer(readLatest({ built: mine, megabytes: 300 }), mine), false);
  assert.equal(isNewer(readLatest({ built: '2026-12-01T10:00:00Z' }), mine), false);
  assert.equal(isNewer(readLatest({ built: 'soon' }), mine), false);
  assert.equal(isNewer(readLatest(null), mine), false);
  assert.deepEqual(readLatest({ built: mine }), { built: mine, megabytes: 0 });
  assert.equal(readLatest({ built: mine, version: '2.15.0' })?.version, '2.15.0');
  assert.equal(readLatest({ built: mine, version: 'newest' })?.version, undefined);
});

// The website's small file must always say which version the installer is, so the Home screen can show it
test('the website says which version the Android installer is', () => {
  const file = JSON.parse(readFileSync(new URL('../../public/android-latest.json', import.meta.url), 'utf8'));
  assert.ok(readLatest(file)?.version, 'public/android-latest.json needs a "version" like 2.15.0');
});
