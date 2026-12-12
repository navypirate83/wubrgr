/* =====================================================================
   TESTS: THE DAILY LIMIT ON WRITTEN ANSWERS (utils/answer.js)
   Only counting: nothing is sent anywhere.
   ===================================================================== */

import {
  EVERYONE_DAILY, PER_PERSON_DAILY, RULES_EVERYONE_DAILY, RULES_PER_PERSON_DAILY, takeAnswerTurn, takeRulesTurn,
} from '../../utils/answer.js';

test('one person and everyone together each have a daily limit, which starts again the next day', () => {
  const today = new Date('2030-01-01T10:00:00Z');
  for (let i = 0; i < PER_PERSON_DAILY; i++) expect(takeAnswerTurn('a', today)).toBe(true);
  expect(takeAnswerTurn('a', today)).toBe(false);

  // Others carry on until everyone's total is used up
  for (let i = PER_PERSON_DAILY; i < EVERYONE_DAILY; i++) expect(takeAnswerTurn(`other-${i}`, today)).toBe(true);
  expect(takeAnswerTurn('late', today)).toBe(false);

  expect(takeAnswerTurn('a', new Date('2030-01-02T00:00:01Z'))).toBe(true);
});

test('the Magic rules search has its own smaller limit, which never uses up the Help\'s answers', () => {
  const today = new Date('2031-01-01T10:00:00Z');
  expect(RULES_PER_PERSON_DAILY).toBeLessThan(PER_PERSON_DAILY);
  expect(RULES_EVERYONE_DAILY).toBeLessThan(EVERYONE_DAILY);
  for (let i = 0; i < RULES_PER_PERSON_DAILY; i++) expect(takeRulesTurn('r', today)).toBe(true);
  expect(takeRulesTurn('r', today)).toBe(false);
  // The same person still has all their Help answers
  expect(takeAnswerTurn('r', today)).toBe(true);
  // Everyone together
  for (let i = RULES_PER_PERSON_DAILY; i < RULES_EVERYONE_DAILY; i++) expect(takeRulesTurn(`o-${i}`, today)).toBe(true);
  expect(takeRulesTurn('late', today)).toBe(false);
  expect(takeRulesTurn('r', new Date('2031-01-02T00:00:01Z'))).toBe(true);
});
