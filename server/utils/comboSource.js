/* =====================================================================
   WHERE THE COMBO CHECK GETS ITS ANSWERS FROM
   There are two ways to find a deck's two-card combos:
   - "api":   ask Commander Spellbook's website (utils/spellbook.js), one request per deck check
   - "local": look in the small daily list kept on this server (utils/localCombos.js), no request at all
   The setting COMBO_SOURCE picks which one the app's own combo check (/combos) uses:
     api            (the start) always ask the website
     local-then-api use the local list when it has loaded, otherwise ask the website
     local          only the local list (if it hasn't loaded, the check says it can't be reached)
   The chat door (utils/mcpDoor.js) never uses this: it ALWAYS uses the local list.
   ===================================================================== */

import { SpellbookError } from './spellbook.js';
import { LocalComboError } from './localCombos.js';

export const COMBO_SOURCES = ['api', 'local-then-api', 'local'];

// Makes the combo check for the route. "api" and "local" are the two ways of asking; "mode" is one of COMBO_SOURCES.
export function createComboSource({ api, local, mode = process.env.COMBO_SOURCE }) {
  const chosen = COMBO_SOURCES.includes(mode) ? mode : 'api';

  async function twoCardCombos(commanders, cards) {
    if (chosen === 'api' || (chosen === 'local-then-api' && !local.ready())) return api.twoCardCombos(commanders, cards);
    try {
      return await local.twoCardCombos(commanders, cards);
    } catch (err) {
      // Not loaded yet: the same "could not be reached" answer the website-based check gives
      if (err instanceof LocalComboError) throw new SpellbookError(0, err.message);
      throw err;
    }
  }

  return { twoCardCombos, mode: chosen };
}
