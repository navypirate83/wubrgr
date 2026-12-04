/* =====================================================================
   HOW FULL THE ACCOUNT IS (/usage)
   Mounted behind requireAuth in app.js. One read-only route:
   - GET /usage   how much room this account's cards take, and the limits:
                  { bytes, bytesLimit, cards, cardsLimit, binders, bindersLimit... }
   The app draws a storage bar from it at the top of Settings. The same
   limits are what saves are held to (see utils/accountLimits.js), so the bar
   and the "that would take your account past..." message always agree.
   Only the signed-in person's own account is ever measured.
   ===================================================================== */

import { Router } from 'express';
import Binder from '../models/Binder.js';
import List from '../models/List.js';
import Deck from '../models/Deck.js';
import { accountUsage, limits } from '../utils/accountLimits.js';
import { handleDbError } from '../middleware/errorHandler.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const owner = req.user.sub;
    const [usage, binders, lists, decks] = await Promise.all([
      accountUsage(owner),
      Binder.countDocuments({ owner }),
      List.countDocuments({ owner }),
      Deck.countDocuments({ owner }),
    ]);
    const limit = limits();
    return res.json({
      bytes: usage.bytes, bytesLimit: limit.bytes,
      cards: usage.cards, cardsLimit: limit.cards,
      binders, bindersLimit: limit.binders,
      lists, listsLimit: limit.lists,
      decks, decksLimit: limit.decks,
    });
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
