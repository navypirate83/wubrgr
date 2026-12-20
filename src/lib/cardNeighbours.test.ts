// Tests for finding the card before and after the open one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourKeys } from './cardNeighbours.ts';

const entries = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];

// A card in the middle has one on each side
test('a middle card has a previous and a next card', () => {
  assert.deepEqual(neighbourKeys(entries, 'b'), { prev: 'a', next: 'c' });
});

// The first card has nothing before it, the last has nothing after it
test('the first and last cards stop at the ends', () => {
  assert.deepEqual(neighbourKeys(entries, 'a'), { prev: undefined, next: 'b' });
  assert.deepEqual(neighbourKeys(entries, 'c'), { prev: 'b', next: undefined });
});

// A card that is not in the list (or no card open) has no neighbours
test('a card that is not in the shown list has no neighbours', () => {
  assert.deepEqual(neighbourKeys(entries, 'z'), {});
  assert.deepEqual(neighbourKeys(entries, null), {});
  assert.deepEqual(neighbourKeys([], 'a'), {});
});

// A list of one card has no neighbours either side
test('a single card has nobody either side', () => {
  assert.deepEqual(neighbourKeys([{ key: 'only' }], 'only'), { prev: undefined, next: undefined });
});
