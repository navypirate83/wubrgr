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

test('"answers left today" is the smaller of a person\'s own turns and what is left of everyone\'s together', () => {
  const today = new Date('2032-01-01T10:00:00Z');
  expect(takeRulesTurn.left('p', today)).toEqual({ left: RULES_PER_PERSON_DAILY, sharedUp: false });
  takeRulesTurn('p', today);
  expect(takeRulesTurn.left('p', today).left).toBe(RULES_PER_PERSON_DAILY - 1);
  // Reading the count never uses a turn
  takeRulesTurn.left('p', today);
  expect(takeRulesTurn.left('p', today).left).toBe(RULES_PER_PERSON_DAILY - 1);

  // Use up the person's own turns: none left, and it is their own limit, not the shared one
  for (let i = 1; i < RULES_PER_PERSON_DAILY; i++) takeRulesTurn('p', today);
  expect(takeRulesTurn.left('p', today)).toEqual({ left: 0, sharedUp: false });

  // Use up everyone's together: a person with turns of their own still sees none, and that it is the shared limit
  for (let i = RULES_PER_PERSON_DAILY; i < RULES_EVERYONE_DAILY; i++) takeRulesTurn(`s-${i}`, today);
  expect(takeRulesTurn.left('fresh', today)).toEqual({ left: 0, sharedUp: true });

  // The next day everything starts again
  expect(takeRulesTurn.left('p', new Date('2032-01-02T00:00:01Z'))).toEqual({ left: RULES_PER_PERSON_DAILY, sharedUp: false });
  // The Help's count is its own
  expect(takeAnswerTurn.left('p', today).left).toBe(PER_PERSON_DAILY);
});
