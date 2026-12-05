/* =====================================================================
   CHECKS FOR THE FEEDBACK FORM'S RULES
   Run with:  node --test src/lib/feedback.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FEEDBACK, checkFeedback, feedbackBody } from './feedback.ts';

test('feedback needs some words, and the email may be left empty', () => {
  assert.equal(checkFeedback({ email: '', message: 'Nice app' }), null);
  assert.match(checkFeedback({ email: '', message: '' }) ?? '', /write your feedback/);
  assert.match(checkFeedback({ email: '', message: '   \n ' }) ?? '', /write your feedback/);
});

test('feedback has a most length: exactly the most is fine, one more is not', () => {
  assert.equal(checkFeedback({ email: '', message: 'x'.repeat(MAX_FEEDBACK) }), null);
  assert.match(checkFeedback({ email: '', message: 'x'.repeat(MAX_FEEDBACK + 1) }) ?? '', /under 2,000 characters/);
});

test('an email that is typed must look like one (spaces around it are ignored)', () => {
  assert.equal(checkFeedback({ email: ' me@example.com ', message: 'Hi' }), null);
  assert.match(checkFeedback({ email: 'me@example', message: 'Hi' }) ?? '', /email address/);
  assert.match(checkFeedback({ email: 'not an email', message: 'Hi' }) ?? '', /email address/);
});

test('the message sent is tidied and says which app sent it', () => {
  assert.deepEqual(
    feedbackBody({ username: ' alex ', email: ' a@b.co ', message: '  Hello\nthere  ' }, { version: '2.8.0', platform: 'web' }),
    { username: 'alex', email: 'a@b.co', message: 'Hello\nthere', app: { version: '2.8.0', platform: 'web' } },
  );
});
