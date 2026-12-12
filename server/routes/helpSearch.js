/* =====================================================================
   SEARCHING THE HELP BY MEANING (/help-search)
   Mounted in app.js behind requireAuth (signed in only) and a limit of 10
   searches a minute for each person. One route:
   - POST /help-search { question }   a short written answer, and the 3 Help
     sections closest in meaning
       -> { results: [{ topic, section, title, snippet, score }], answer, covered, source }
          score is how close it is (nearer 1 = closer)
          answer is a few sentences written from the Help, or null
          source is the section the answer came from { topic, section, title }, or null
          covered: true (answered), false (the Help doesn't answer it), or
          null (no answer was written: the daily limit, or the AI failed)
          left is how many written answers this person has left today:
          { left, sharedUp } (sharedUp: everyone's shared limit ran out)
   The finding and writing are in utils/helpAsk.js.
   The PRISM and Admin topics are only searched for people with those
   rights, the same as on the Help screen.
   The question itself is never saved or written to a log.
   ===================================================================== */

import { Router } from 'express';
import { SearchDown, askHelp } from '../utils/helpAsk.js';
import { takeAnswerTurn } from '../utils/answer.js';
import { hasRight } from '../utils/roles.js';
import { log } from '../utils/log.js';
import { handleDbError } from '../middleware/errorHandler.js';

// The longest question taken
const MAX_QUESTION = 300;
// The topics that need a right of the same name
const PRIVATE_TOPICS = ['prism', 'admin'];

const router = Router();

router.post('/', async (req, res) => {
  // The question: some words, and not a whole essay
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) {
    return res.status(400).json({ error: `Type a question of up to ${MAX_QUESTION} characters` });
  }

  try {
    // Hide the private topics from people without those rights
    const hidden = PRIVATE_TOPICS.filter((right) => !hasRight(req.user.roles, right));
    const found = await askHelp(question, { hidden, mayWrite: () => takeAnswerTurn(String(req.user.id)) });
    // (also say how many written answers are left today, after this one)
    return res.json({ ...found, left: takeAnswerTurn.left(String(req.user.id)) });
  } catch (err) {
    if (err instanceof SearchDown) {
      log.warn('help_search_ai_failed', { message: err.message });
      return res.status(503).json({ error: 'Search isn\'t available right now. The Help topics still work.' });
    }
    return handleDbError(err, res);
  }
});

export default router;
