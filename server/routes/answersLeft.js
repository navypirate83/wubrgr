/* =====================================================================
   HOW MANY WRITTEN ANSWERS ARE LEFT TODAY (/answers-left)
   Mounted in app.js behind requireAuth (signed in only). One route:
   - GET /answers-left   -> { help: { left, sharedUp }, rules: { left, sharedUp } }
     how many AI-written answers this person can still have today in the
     Help search and in the Magic rules search (each has its own limit, see
     utils/answer.js). "sharedUp" is true when everyone's shared limit for
     that search has run out. It only reads the counts: it asks no AI
     service and uses none of the limits, so the Help screen can show it as
     soon as it opens.
   ===================================================================== */

import { Router } from 'express';
import { takeAnswerTurn, takeRulesTurn } from '../utils/answer.js';

const router = Router();

router.get('/', (req, res) => {
  const id = String(req.user.id);
  res.json({ help: takeAnswerTurn.left(id), rules: takeRulesTurn.left(id) });
});

export default router;
