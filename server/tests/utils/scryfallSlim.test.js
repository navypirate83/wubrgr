/* =====================================================================
   TESTS: TRIMMING A CARD (utils/scryfallSlim.js)
   The trimmed card must still carry what a deck's rules need: its color
   identity (a black card in a green-red-blue commander's deck is flagged
   by it) and its keywords (Partner, Choose a Background...).
   ===================================================================== */

import { slimCard } from '../../utils/scryfallSlim.js';

test('a trimmed card keeps its color identity and its keywords', () => {
  const slim = slimCard({
    id: 'a', name: 'Doom Blade', set: 'msc', collector_number: '1', colors: ['B'], color_identity: ['B'],
    keywords: ['Partner'], oracle_text: 'Destroy target nonblack creature.', all_parts: [{ id: 'x' }], edhrec_rank: 5,
  });
  expect(slim.color_identity).toEqual(['B']);
  expect(slim.keywords).toEqual(['Partner']);
  // (and things the app doesn't use are still left out)
  expect(slim.all_parts).toBeUndefined();
  expect(slim.edhrec_rank).toBeUndefined();
});

test('a colorless card keeps an empty identity, not a missing one', () => {
  const slim = slimCard({ id: 'b', name: 'Sol Ring', set: 'c21', collector_number: '2', colors: [], color_identity: [] });
  expect(slim.color_identity).toEqual([]);
});
