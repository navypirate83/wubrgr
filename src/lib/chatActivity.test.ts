/* =====================================================================
   CHECKS FOR THE CHAT ACTIVITY LIST'S HELPERS
   Run with:  node --test src/lib/chatActivity.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { countFor, lineToText, linesToText, visibleLines, type ActivityLine } from './chatActivity.ts';

// Three pretend lines, newest first (the way the server sends them)
const line = (id: string, at: string, result: ActivityLine['result'], deckName: string, ability: string, what: string, madeBy = 'Claude'): ActivityLine =>
  ({ id, at, result, deckName, ability, what, madeBy });
const LINES: ActivityLine[] = [
  line('c', '2026-12-21T14:05:40.000Z', 'undone', 'Atraxa Counters', 'undo', 'Put the deck back.', 'you, in the app'),
  line('b', '2026-12-21T14:02:31.000Z', 'changed', 'Atraxa Counters', 'add_deck_cards', 'Added 2 cards'),
  line('a', '2026-12-21T14:02:04.000Z', 'refused', '', 'delete_deck', 'No such ability exists.'),
];

test('each chip counts the lines it would show', () => {
  assert.equal(countFor(LINES, 'all'), 3);
  assert.equal(countFor(LINES, 'changed'), 1);
  assert.equal(countFor(LINES, 'looked'), 0);
});

test('a chip and the search box both narrow the list, ignoring capitals', () => {
  assert.deepEqual(visibleLines(LINES, 'all', '').map((l) => l.id), ['c', 'b', 'a']);
  assert.deepEqual(visibleLines(LINES, 'refused', '').map((l) => l.id), ['a']);
  assert.deepEqual(visibleLines(LINES, 'all', 'ATRAXA').map((l) => l.id), ['c', 'b']);
  assert.deepEqual(visibleLines(LINES, 'changed', 'atraxa').map((l) => l.id), ['b']);
  assert.deepEqual(visibleLines(LINES, 'all', 'delete_deck').map((l) => l.id), ['a']);
  assert.deepEqual(visibleLines(LINES, 'all', '  ').map((l) => l.id), ['c', 'b', 'a']);
  assert.deepEqual(visibleLines(LINES, 'all', 'zzz'), []);
});

test('a line copies as one row of plain text with the time in UTC', () => {
  assert.equal(lineToText(LINES[1]), '2026-12-21 14:02:31 UTC | Changed | Atraxa Counters | add_deck_cards | Claude | Added 2 cards');
  assert.equal(lineToText(LINES[2]), '2026-12-21 14:02:04 UTC | Refused | (no deck) | delete_deck | Claude | No such ability exists.');
});

test('copied lines run oldest first, one per row', () => {
  const rows = linesToText(LINES).split('\n');
  assert.equal(rows.length, 3);
  assert.ok(rows[0].includes('delete_deck'));
  assert.ok(rows[2].includes('undo'));
});
