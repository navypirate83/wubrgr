/* Checks the scope limit on the outside rules helper: only the three rules tools may be asked for. */
import { jest } from '@jest/globals';

const { callOracle, ALLOWED_TOOLS } = await import('../../utils/rulesOracle.js');

describe('callOracle scope limit', () => {
  // The list is exactly the three rules tools
  test('only the three rules tools are allowed', () => {
    expect(ALLOWED_TOOLS).toEqual(['lookup_rule', 'get_keyword', 'get_glossary']);
  });

  // Card, price and combo tools are refused straight away (the helper is never started)
  test.each(['get_prices', 'search_cards', 'find_combos', 'analyze_deck'])('%s is refused', async (tool) => {
    await expect(callOracle(tool, {})).rejects.toThrow('is not allowed here');
  });
});
