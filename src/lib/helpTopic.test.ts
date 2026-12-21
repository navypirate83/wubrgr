/* =====================================================================
   CHECKS FOR WHICH HELP TOPIC GOES WITH WHICH SCREEN
   Run with:  node --test src/lib/helpTopic.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { helpTopicFor } from './helpTopic.ts';

test('the main screens each open their own topic', () => {
  assert.equal(helpTopicFor('/search'), 'finder');
  assert.equal(helpTopicFor('/settings'), 'settings');
  assert.equal(helpTopicFor('/admin'), 'admin');
  assert.equal(helpTopicFor('/health'), 'admin-health');
  assert.equal(helpTopicFor('/activity'), 'admin-activity');
});

test('the shelf pages and what opens from them', () => {
  assert.equal(helpTopicFor('/binders'), 'my-binders');
  assert.equal(helpTopicFor('/binders/lists'), 'my-binders');
  assert.equal(helpTopicFor('/binders/decks'), 'my-binders');
  assert.equal(helpTopicFor('/binders/prism'), 'my-binders');
  assert.equal(helpTopicFor('/binders/abc123'), 'binder');
  assert.equal(helpTopicFor('/binders/list/abc123'), 'my-binders-lists');
  assert.equal(helpTopicFor('/binders/deck/abc123'), 'my-binders-decks');
  assert.equal(helpTopicFor('/binders/prismset/abc123'), 'prism');
});

test('Scan opens the scanning section', () => {
  assert.equal(helpTopicFor('/scan'), 'my-binders-scan');
});

test('a trailing slash makes no difference, and Home and Help have no topic', () => {
  assert.equal(helpTopicFor('/search/'), 'finder');
  assert.equal(helpTopicFor('/'), undefined);
  assert.equal(helpTopicFor('/help'), undefined);
});
