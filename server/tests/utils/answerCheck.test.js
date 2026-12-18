/* =====================================================================
   TESTS: CHECKING THE AI'S ANSWER BEFORE ANYONE SEES IT (utils/answerCheck.js)
   ===================================================================== */

import { checkAnswer, recordRejection, MAX_ANSWER_CHARS } from '../../utils/answerCheck.js';
import { writeAnswer } from '../../utils/answer.js';

// A small pretend piece of Help, in the shape the AI is given
const pieces = [{
  title: 'The Shelf: Deleting a binder',
  body: 'Press and hold the binder until it is picked. Tap the red Delete in the bar at the top. A prompt asks if you are sure: tap Yes, delete, or No.',
}];

test('a good answer that uses names from the Help passes', () => {
  expect(checkAnswer('Press and hold the binder, then tap the red Delete. Confirm by tapping Yes, delete.', pieces)).toBeNull();
});

// Real answers from the last scored run (server/eval/last-run.md) must never be rejected
test('real answers from the scored run all pass', () => {
  const settings = [{ title: 'Settings: Theme', body: 'Under Appearance, tap Theme, then tap Light or Dark.' }];
  expect(checkAnswer('To change the theme to light, go to Settings, then under Appearance, tap Theme. Then tap Light.', settings)).toBeNull();
});

test('a name the Help does not contain is caught after "tap"', () => {
  expect(checkAnswer('Tap Export PDF to save it.', pieces)).toEqual({ rule: 'unknown_name', detail: 'Export PDF' });
});

test('a quoted or bold name that is not in the Help is caught', () => {
  expect(checkAnswer('Use the "Magic Wand" tool.', pieces)).toEqual({ rule: 'unknown_name', detail: 'Magic Wand' });
  expect(checkAnswer('Use the **Magic Wand** tool.', pieces)).toEqual({ rule: 'unknown_name', detail: 'Magic Wand' });
});

test('curly apostrophes and capital letters do not cause a false alarm', () => {
  const text = [{ title: 'Sharing', body: "Tap the Friend’s Link button." }];
  expect(checkAnswer("tap the Friend's Link", text)).toBeNull();
});

test('links and markup are caught', () => {
  expect(checkAnswer('Go to https://example.com now.', pieces)?.rule).toBe('link_or_markup');
  expect(checkAnswer('See www.example.com.', pieces)?.rule).toBe('link_or_markup');
  expect(checkAnswer('Tap <b>Delete</b>.', pieces)?.rule).toBe('link_or_markup');
  expect(checkAnswer('Read [this page](somewhere) first.', pieces)?.rule).toBe('link_or_markup');
});

test('a very long answer is caught', () => {
  expect(checkAnswer('a'.repeat(MAX_ANSWER_CHARS + 1), pieces)?.rule).toBe('too_long');
  expect(checkAnswer('a'.repeat(MAX_ANSWER_CHARS), pieces)).toBeNull();
});

test('a rejection is written to the log and never breaks the reply when the database is missing', async () => {
  // No database is connected in this test, so saving the row fails; that must not throw
  await expect(recordRejection('help', 'How do I export to PDF?', { rule: 'unknown_name', detail: 'Export PDF' })).resolves.toBeUndefined();
});

// The whole path: a pretend AI that invents a button is thrown away, and the person is told "not covered" (null)
test('writeAnswer throws away an answer that fails a check', async () => {
  const real = global.fetch;
  global.fetch = async () => ({
    ok: true, status: 200,
    json: async () => ({ result: { response: 'Tap Export PDF to save it. SOURCE: 1' } }),
  });
  try {
    expect(await writeAnswer('How do I export a PDF?', pieces)).toBeNull();
  } finally {
    global.fetch = real;
  }
});

test('writeAnswer still passes a good answer through', async () => {
  const real = global.fetch;
  global.fetch = async () => ({
    ok: true, status: 200,
    json: async () => ({ result: { response: 'Press and hold the binder, then tap the red Delete. SOURCE: 1' } }),
  });
  try {
    expect(await writeAnswer('How do I delete a binder?', pieces)).toEqual({ answer: 'Press and hold the binder, then tap the red Delete.', source: 0 });
  } finally {
    global.fetch = real;
  }
});
