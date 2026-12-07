/* =====================================================================
   TESTS: THE HELP TEXT AND ITS SEARCHABLE COPY
   Search reads server/data/help-chunks.json, a copy of the Help's words.
   If the Help changes and the copy isn't rebuilt, search would quietly
   answer from old text, so the first test fails instead.
   Fix that failure with:   node scripts/help-chunks.mjs
   The last test catches words that would run together on screen.
   ===================================================================== */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildChunks, CHUNKS_FILE } from '../../../scripts/help-chunks.mjs';

// Build the chunks afresh from the Help, and compare with the saved copy
test('the saved copy of the Help matches the Help (if not, run: node scripts/help-chunks.mjs)', () => {
  const saved = JSON.parse(readFileSync(CHUNKS_FILE, 'utf8'));
  assert.deepEqual(saved, buildChunks());
});

// Each chunk must fit the AI model, and carry what a search result needs
test('every chunk is small enough for the model and says where it came from', () => {
  for (const chunk of buildChunks()) {
    assert.ok(chunk.topic && chunk.section && chunk.title && chunk.text, 'a chunk is missing something');
    assert.ok(chunk.text.split(' ').length <= 300, `too long: ${chunk.title}`);
  }
});

// A line break right beside <Strong> and friends swallows the space there ("the redDelete"), so catch it:
// text must not end a line just before one of those tags, and a closing tag must not end a line just before text
test('no line break in the Help swallows a space', () => {
  const lines = readFileSync(new URL('./helpTopics.tsx', import.meta.url), 'utf8').split(/\r?\n/);
  const bad: string[] = [];
  for (let i = lines.findIndex((l) => l.startsWith('export const helpTopics')); i < lines.length - 1; i++) {
    const line = lines[i].trimEnd();
    const next = lines[i + 1].trim();
    // (a tag whose words start with a space, like <Strong> Name</Strong>, keeps its own space)
    const beforeTag = /^<(Strong|Em|HelpLink|Key)\b[^>]*>(?!\s)/.test(next) && /[A-Za-z0-9.,;:!?]$/.test(line);
    const afterTag = /<\/(Strong|Em|HelpLink|Key)>$/.test(line) && /^[A-Za-z0-9(]/.test(next);
    if (beforeTag || afterTag) bad.push(`line ${i + 1}: ${line.slice(-30)} | ${next.slice(0, 30)}`);
  }
  assert.deepEqual(bad, []);
});
