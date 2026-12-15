/* =====================================================================
   ASKING THE HELP A QUESTION (the whole RAG pipeline, in one place)
   1. turn the question into numbers
   2. find the Help pieces closest in meaning
   3. leave out any piece that tries to give the AI orders (utils/screen.js)
   4. have the AI write a short answer from what's left, naming its source
   The web route (routes/helpSearch.js) and the quality test
   (scripts/eval-help.mjs) both use this, so the test measures exactly what
   people get.
   ===================================================================== */

import { and, cosineDistance, notInArray, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { helpChunks } from '../db/schema.js';
import { embed } from './embed.js';
import { writeAnswer } from './answer.js';
import { findInjection } from './screen.js';
import { log } from './log.js';

// How many sections are listed, and how many pieces the answer is written from
const RESULTS = 3;
const ANSWER_CHUNKS = 6;

// How many exact-word matches are put in front of the closest-in-meaning ones
const KEYWORD_RESULTS = 3;
// Small everyday words that say nothing about the topic, so they are not searched for exactly
const SMALL_WORDS = new Set(['the', 'and', 'for', 'how', 'what', 'why', 'who', 'when', 'where', 'can', 'does', 'do', 'did', 'are', 'was',
  'with', 'that', 'this', 'from', 'have', 'has', 'you', 'your', 'about', 'into', 'there', 'which', 'would', 'could', 'should', 'make', 'get']);

// The words of a question worth looking for exactly: letters and digits only (so nothing odd can reach
// the database), at least 3 long, not an everyday small word, no repeats, at most 6
export function searchTerms(question) {
  const words = String(question).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !SMALL_WORDS.has(w));
  return [...new Set(words)].slice(0, 6);
}

// The AI that turns words into numbers couldn't be reached
export class SearchDown extends Error {}

// The first words of a piece, cut at the end of a word, to show under a result
function snippet(text) {
  if (text.length <= 160) return text;
  return `${text.slice(0, 160).replace(/\s+\S*$/, '')}…`;
}

// Where something came from, as the app needs it to link there
const placeOf = (row) => ({ topic: row.topic, section: row.section, title: row.title });

// "hidden": topics this person may not see. "mayWrite()": may an answer be written (the daily limit)?
// Gives back { results, answer, covered, source }.
export async function askHelp(question, { hidden = [], mayWrite = () => true } = {}) {
  // Turn the question into numbers, the same way the Help pieces were
  let numbers;
  try {
    [numbers] = await embed([question]);
  } catch (err) {
    throw new SearchDown(err.message);
  }

  // Ask the database for the closest pieces ("distance" is how far apart in meaning: smaller is closer)
  const distance = cosineDistance(helpChunks.embedding, numbers);
  const found = await db()
    .select({
      topic: helpChunks.topic, section: helpChunks.section, title: helpChunks.title,
      body: helpChunks.body, score: sql`1 - (${distance})`.mapWith(Number),
    })
    .from(helpChunks)
    .where(hidden.length ? notInArray(helpChunks.topic, hidden) : undefined)
    .orderBy(distance)
    .limit(15);

  // Also look for the question's own words, exactly as typed. Searching by meaning is weak for a lone,
  // unusual word (like a new bracket name), so Help pieces that contain EVERY word are put in front.
  // (It only reads words, so it can't be tricked by what is typed: the words are plain letters and digits.)
  const terms = searchTerms(question);
  let exact = [];
  if (terms.length) {
    const haystack = sql`lower(${helpChunks.title} || ' ' || ${helpChunks.body})`;
    const hasAll = and(...terms.map((t) => sql`position(${t} in ${haystack}) > 0`));
    exact = await db()
      .select({
        topic: helpChunks.topic, section: helpChunks.section, title: helpChunks.title,
        body: helpChunks.body, score: sql`1`.mapWith(Number),
      })
      .from(helpChunks)
      .where(hidden.length ? and(hasAll, notInArray(helpChunks.topic, hidden)) : hasAll)
      // a word in the section's title first, then the closest in meaning
      .orderBy(sql`(position(${terms[0]} in lower(${helpChunks.title})) > 0) desc`, distance)
      .limit(KEYWORD_RESULTS);
  }
  // Exact matches first, then the closest in meaning, with no piece listed twice
  const have = new Set();
  const merged = [...exact, ...found].filter((r) => {
    const key = `${r.section}|${r.body}`;
    if (have.has(key)) return false;
    have.add(key);
    return true;
  });

  // Drop any piece that tries to give orders, and write down that it happened
  const rows = merged.filter((row) => {
    const caught = findInjection(`${row.title}\n${row.body}`);
    if (caught) {
      log.warn('help_injection_blocked', {
        section: row.section, rule: caught.rule, attempted: caught.matched,
        action: 'left out before the AI or the person saw it',
      });
    }
    return !caught;
  });

  // One section can have several pieces: list only its best one (the rows are already closest first)
  const seen = new Set();
  const results = [];
  for (const row of rows) {
    if (seen.has(row.section)) continue;
    seen.add(row.section);
    results.push({ ...placeOf(row), snippet: snippet(row.body), score: Math.round(row.score * 1000) / 1000 });
    if (results.length === RESULTS) break;
  }

  // Write the answer. If today's limit is used up or the AI fails, the sections are still given back.
  const pieces = rows.slice(0, ANSWER_CHUNKS);
  let answer = null;
  let covered = null;
  let source = null;
  if (pieces.length && mayWrite()) {
    try {
      const written = await writeAnswer(question, pieces);
      covered = written !== null;
      if (written) {
        answer = written.answer;
        source = placeOf(pieces[written.source]);
      }
    } catch (err) {
      log.warn('help_answer_failed', { message: err.message });
    }
  }
  return { results, answer, covered, source };
}
