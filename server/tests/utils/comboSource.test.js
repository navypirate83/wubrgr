/* =====================================================================
   TESTS: WHERE THE APP'S COMBO CHECK GETS ITS ANSWERS (utils/comboSource.js)
   "api" asks the website, "local" uses only the daily list (and says "could
   not be reached" when it has not loaded), "local-then-api" uses the list when
   it is there and the website when it is not.
   ===================================================================== */

import { createComboSource } from '../../utils/comboSource.js';
import { SpellbookError } from '../../utils/spellbook.js';
import { LocalComboError } from '../../utils/localCombos.js';

const fakeApi = () => ({ calls: 0, async twoCardCombos() { this.calls += 1; return { combos: [{ id: 'api' }], stale: false }; } });
const fakeLocal = (loaded) => ({ calls: 0, ready: () => loaded, async twoCardCombos() { this.calls += 1; if (!loaded) throw new LocalComboError('not loaded'); return { combos: [{ id: 'local' }], stale: false }; } });

test('the start is the website only, and an odd setting counts as that', async () => {
  for (const mode of [undefined, 'api', 'nonsense']) {
    const api = fakeApi();
    const local = fakeLocal(true);
    const source = createComboSource({ api, local, mode });
    expect(source.mode).toBe('api');
    expect((await source.twoCardCombos([], ['A'])).combos[0].id).toBe('api');
    expect(local.calls).toBe(0);
  }
});

test('"local" uses only the list and says "could not be reached" when it is not there', async () => {
  const api = fakeApi();
  const ready = createComboSource({ api, local: fakeLocal(true), mode: 'local' });
  expect((await ready.twoCardCombos([], ['A'])).combos[0].id).toBe('local');
  const notReady = createComboSource({ api, local: fakeLocal(false), mode: 'local' });
  await expect(notReady.twoCardCombos([], ['A'])).rejects.toBeInstanceOf(SpellbookError);
  expect(api.calls).toBe(0);
});

test('"local-then-api" uses the list when it is loaded and the website when it is not', async () => {
  const api = fakeApi();
  expect((await createComboSource({ api, local: fakeLocal(true), mode: 'local-then-api' }).twoCardCombos([], ['A'])).combos[0].id).toBe('local');
  expect(api.calls).toBe(0);
  expect((await createComboSource({ api, local: fakeLocal(false), mode: 'local-then-api' }).twoCardCombos([], ['A'])).combos[0].id).toBe('api');
  expect(api.calls).toBe(1);
});
