/* Checks the exact-word part of the Help search: which words of a question are looked for. */
import { searchTerms } from '../../utils/helpAsk.js';

describe('searchTerms', () => {
  test('keeps a lone unusual word', () => {
    expect(searchTerms('Battlecruiser')).toEqual(['battlecruiser']);
  });
  test('drops small everyday words, short words and repeats', () => {
    expect(searchTerms('What is the bracket 2 Battlecruiser, battlecruiser?')).toEqual(['bracket', 'battlecruiser']);
  });
  test('turns odd characters into breaks, so only letters and digits remain', () => {
    expect(searchTerms("100%'; drop table--")).toEqual(['100', 'drop', 'table']);
  });
  test('gives nothing for an empty question and at most 6 words', () => {
    expect(searchTerms('  ')).toEqual([]);
    expect(searchTerms('aaa bbb ccc ddd eee fff ggg hhh')).toHaveLength(6);
  });
});
