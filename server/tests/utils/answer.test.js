/* =====================================================================
   TESTS: THE DAILY LIMIT ON WRITTEN ANSWERS (utils/answer.js)
   Only counting: nothing is sent anywhere.
   ===================================================================== */

import { EVERYONE_DAILY, PER_PERSON_DAILY, takeAnswerTurn } from '../../utils/answer.js';

test('one person and everyone together each have a daily limit, which starts again the next day', () => {
  const today = new Date('2030-01-01T10:00:00Z');
  for (let i = 0; i < PER_PERSON_DAILY; i++) expect(takeAnswerTurn('a', today)).toBe(true);
  expect(takeAnswerTurn('a', today)).toBe(false);

  // Others carry on until everyone's total is used up
  for (let i = PER_PERSON_DAILY; i < EVERYONE_DAILY; i++) expect(takeAnswerTurn(`other-${i}`, today)).toBe(true);
  expect(takeAnswerTurn('late', today)).toBe(false);

  expect(takeAnswerTurn('a', new Date('2030-01-02T00:00:01Z'))).toBe(true);
});
