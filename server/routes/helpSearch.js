/* =====================================================================
   SEARCHING THE HELP BY MEANING (/help-search)
   Mounted in app.js behind requireAuth (signed in only) and a limit of 10
   searches a minute for each person. One route:
   - POST /help-search { question }   a short written answer, and the 3 Help
     sections closest in meaning
       -> { results: [{ topic, section, title, snippet, score }], answer, covered }
          score is how close it is (nearer 1 = closer)
          answer is a few sentences written from the Help, or null
          covered: true (answered), false (the Help doesn't answer it), or
          null (no answer was written: the daily limit, or the AI failed)
   The question is turned into numbers by Cloudflare's AI (utils/embed.js)
   and the database finds the Help chunks whose numbers are closest. Then
   utils/answer.js writes the answer from those chunks, and nothing else.
   The PRISM and Admin topics are only searched for people with those
   rights, the same as on the Help screen.
   The question itself is never saved or written to a log.
   ===================================================================== */

import { Router } from 'express';
import { cosineDistance, notInArray, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { helpChunks } from '../db/schema.js';
import { embed } from '../utils/embed.js';
import { takeAnswerTurn, writeAnswer } from '../utils/answer.js';
import { hasRight } from '../utils/roles.js';
import { log } from '../utils/log.js';
import { handleDbError } from '../middleware/errorHandler.js';

// The longest question taken, and how many sections are given back
const MAX_QUESTION = 300;
const RESULTS = 3;
// How many of the closest chunks the written answer is based on
const ANSWER_CHUNKS = 6;
// The topics that need a right of the same name
const PRIVATE_TOPICS = ['prism', 'admin'];

const router = Router();

// The first words of a chunk, cut at the end of a word, to show under a result
function snippet(text) {
  if (text.length <= 160) return text;
  return `${text.slice(0, 160).replace(/\s+\S*$/, '')}…`;
}

router.post('/', async (req, res) => {
  // The question: some words, and not a whole essay
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) {
    return res.status(400).json({ error: `Type a question of up to ${MAX_QUESTION} characters` });
  }

  // Turn the question into numbers, the same way the Help chunks were
  let numbers;
  try {
    [numbers] = await embed([question]);
  } catch (err) {
    log.warn('help_search_ai_failed', { message: err.message });
    return res.status(503).json({ error: 'Search isn\'t available right now. The Help topics still work.' });
  }

  try {
    // Hide the private topics from people without those rights
    const hidden = PRIVATE_TOPICS.filter((right) => !hasRight(req.user.roles, right));

    // Ask the database for the closest chunks ("distance" is how far apart in meaning: smaller is closer)
    const distance = cosineDistance(helpChunks.embedding, numbers);
    const rows = await db()
      .select({
        topic: helpChunks.topic, section: helpChunks.section, title: helpChunks.title,
        body: helpChunks.body, score: sql`1 - (${distance})`.mapWith(Number),
      })
      .from(helpChunks)
      .where(hidden.length ? notInArray(helpChunks.topic, hidden) : undefined)
      .orderBy(distance)
      .limit(15);

    // One section can have several chunks: keep only its best one (the rows are already closest first)
    const seen = new Set();
    const results = [];
    for (const row of rows) {
      if (seen.has(row.section)) continue;
      seen.add(row.section);
      results.push({
        topic: row.topic, section: row.section, title: row.title,
        snippet: snippet(row.body), score: Math.round(row.score * 1000) / 1000,
      });
      if (results.length === RESULTS) break;
    }
    // Write the answer from the closest chunks (the private topics were already left out above).
    // If today's limit is used up or the AI fails, the sections are still given back.
    let answer = null;
    let covered = null;
    if (rows.length && takeAnswerTurn(String(req.user.id))) {
      try {
        answer = await writeAnswer(question, rows.slice(0, ANSWER_CHUNKS));
        covered = answer !== null;
      } catch (err) {
        log.warn('help_answer_failed', { message: err.message });
      }
    }
    return res.json({ results, answer, covered });
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
