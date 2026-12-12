// Tests: the "written answers left today" line (lib/answersLeft.ts)
import test from 'node:test';
import assert from 'node:assert/strict';
import { leftWords } from './answersLeft.ts';

test('the line says how many are left, and says so plainly at none', () => {
  assert.equal(leftWords({ left: 7, sharedUp: false }, 'rules'), '7 written answers left today.');
  assert.equal(leftWords({ left: 1, sharedUp: false }, 'rules'), '1 written answer left today.');
  assert.equal(leftWords({ left: 0, sharedUp: false }, 'rules'), 'No written answers left today. You still get the matching rules.');
});

test('when it is everyone\'s shared limit that has run out, it says that instead', () => {
  assert.equal(
    leftWords({ left: 0, sharedUp: true }, 'sections'),
    "Today's shared limit for written answers is used up. You still get the matching sections.",
  );
});
