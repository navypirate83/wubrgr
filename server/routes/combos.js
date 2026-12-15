/* =====================================================================
   COMBO CHECK ROUTE (/combos)
   The deck page's Power bracket window asks this: "which two-card combos
   does this deck have?". The server asks Commander Spellbook (see
   utils/spellbook.js), keeps the answer for a few hours, and sends back a
   short list. Brackets 1 to 3 allow no two-card combos.
   - POST /combos   body: { commanders: ["name", ...], cards: ["name", ...] }
                    answer: { combos: [{ id, cards: [a, b], produces: [...], url }], stale }
   Only card names are sent on to Commander Spellbook, nothing about the
   person. Mounted behind requireAuth in app.js. Each person has their own
   limit per minute, so nobody can use up our allowance with Commander Spellbook.
   ===================================================================== */

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { SpellbookError } from '../utils/spellbook.js';

// The most distinct cards one check may hold (a Commander deck has 100)
const MAX_CARDS = 400;
const MAX_COMMANDERS = 4;
const isName = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= 200;

// spellbook: the lookups (the tests give a fake one); limit: checks per person per minute
export function createCombosRouter(spellbook, limit = 6) {
  const router = Router();
  router.use(rateLimit({
    windowMs: 60 * 1000,
    limit,
    keyGenerator: (req) => req.user.id,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many combo checks. Please wait a minute and try again.' },
  }));

  router.post('/', async (req, res) => {
    const { commanders = [], cards } = req.body ?? {};
    if (!Array.isArray(cards) || cards.length === 0 || cards.length > MAX_CARDS || !cards.every(isName)) {
      return res.status(400).json({ error: `cards must be a list of 1 to ${MAX_CARDS} card names` });
    }
    if (!Array.isArray(commanders) || commanders.length > MAX_COMMANDERS || !commanders.every(isName)) {
      return res.status(400).json({ error: `commanders must be a list of up to ${MAX_COMMANDERS} card names` });
    }
    try {
      const { combos, stale } = await spellbook.twoCardCombos(commanders.map((n) => n.trim()), cards.map((n) => n.trim()));
      return res.json({
        combos: combos.map((c) => ({ id: c.id, cards: c.cards, produces: c.produces, url: `https://commanderspellbook.com/combo/${encodeURIComponent(c.id)}/` })),
        stale,
      });
    } catch (err) {
      if (!(err instanceof SpellbookError)) throw err;
      if (err.status === 429) {
        if (err.retryAfterSeconds) res.set('Retry-After', String(err.retryAfterSeconds));
        return res.status(503).json({ error: 'The combo list is busy right now. Please try again in a moment.' });
      }
      return res.status(502).json({ error: 'The combo list could not be reached. Please try again in a moment.' });
    }
  });

  return router;
}
