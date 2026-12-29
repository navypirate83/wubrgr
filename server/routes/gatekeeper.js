/* =====================================================================
   GATEKEEPER ROUTES (/gatekeeper/...)
   - POST /gatekeeper/report   the owner's computer sends one run's results (needs the upload key, checked
                               in app.js before the body is read). It can add results and nothing else.
   Reading them is GET /admin/gatekeeper (routes/admin.js).
   ===================================================================== */

import { Router } from 'express';
import { saveRun } from '../db/gatekeeper.js';
import { handleDbError } from '../middleware/errorHandler.js';

const router = Router();

const VERDICTS = ['right', 'wrong', 'unsure', 'none'];
const FIXES = ['proposed', 'confirmed', 'gave up'];
// Text only, shortened to fit
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// Keep only the things the page shows, so nothing unexpected is ever stored. Gives null if it makes no sense.
function cleanItem(item) {
  if (!item || !Number.isInteger(item.n) || !VERDICTS.includes(item.verdict)) return null;
  const clean = { n: item.n, verdict: item.verdict, reason: text(item.reason, 300) };
  if (item.fix && FIXES.includes(item.fix.status)) {
    const { status, name, set, number, lang } = item.fix;
    clean.fix = { status, name: text(name, 200), set: text(set, 10), number: text(number, 20), lang: text(lang, 10) };
  }
  return clean;
}

router.post('/report', async (req, res) => {
  const body = req.body ?? {};
  const name = text(body.name, 60);
  const ranAt = new Date(body.ranAt);
  const items = Array.isArray(body.items) && body.items.length <= 500 ? body.items.map(cleanItem) : null;
  if (!name || Number.isNaN(ranAt.getTime()) || !items || items.includes(null)) {
    return res.status(400).json({ error: 'That is not a Gatekeeper run' });
  }
  const problems = (Array.isArray(body.problems) ? body.problems : []).slice(0, 20).map((p) => text(p, 500));
  const streak = Number.isInteger(body.streak) && body.streak >= 0 ? body.streak : 0;
  try {
    await saveRun({ name, ranAt, ok: body.ok !== false, problems, items, approved: body.approved === true, streak });
    return res.json({ ok: true });
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
