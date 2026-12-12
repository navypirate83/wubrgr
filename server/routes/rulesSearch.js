/* =====================================================================
   SEARCHING THE MAGIC RULES (/rules-search)
   Mounted in app.js behind requireAuth (signed in only) and a limit of 10
   questions a minute for each person. One route:
   - POST /rules-search { question }   a short written answer, and the
     rules that matched
       -> { results: [{ title, snippet, text }], answer, covered, source, left }
          results are the best matching rules, glossary entries and
          keywords from the Comprehensive Rules
          answer is a few sentences written from them, or null
          source is the rule the answer came from { title }, or null
          covered: true (answered), false (the rules text doesn't answer
          it), or null (no answer was written: the daily limit, or the AI
          failed)
          left is how many written answers this person has left today:
          { left, sharedUp } (sharedUp: everyone's shared limit ran out)
   The finding is in utils/rulesAsk.js, which asks an outside MCP server
   (mtg-oracle, see utils/rulesOracle.js). This is separate from the Help
   search (routes/helpSearch.js): its own data, instructions and daily limit.
   The question itself is never saved or written to a log.
   ===================================================================== */

import { Router } from 'express';
import { askRules } from '../utils/rulesAsk.js';
import { RulesDown } from '../utils/rulesOracle.js';
import { takeRulesTurn } from '../utils/answer.js';
import { log } from '../utils/log.js';

// The longest question taken
const MAX_QUESTION = 300;

const router = Router();

router.post('/', async (req, res) => {
  // The question: some words, and not a whole essay
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) {
    return res.status(400).json({ error: `Type a question of up to ${MAX_QUESTION} characters` });
  }

  try {
    const found = await askRules(question, { mayWrite: () => takeRulesTurn(String(req.user.id)) });
    // (also say how many written answers are left today, after this one)
    return res.json({ ...found, left: takeRulesTurn.left(String(req.user.id)) });
  } catch (err) {
    if (err instanceof RulesDown) {
      log.warn('rules_search_not_ready', { message: err.message });
      return res.status(503).json({ error: "The Magic rules aren't ready right now. Please try again in a minute." });
    }
    log.error('rules_search_failed', { message: err.message });
    return res.status(500).json({ error: 'Something went wrong searching the rules.' });
  }
});

export default router;
