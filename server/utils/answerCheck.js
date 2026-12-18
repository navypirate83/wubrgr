/* =====================================================================
   CHECKING THE AI'S ANSWER BEFORE ANYONE SEES IT
   The AI writes an answer from pieces of the Help (or of the Magic rules).
   Before the answer goes to a person, it must pass four small checks. If
   it fails one, it is thrown away: the person is told "the Help doesn't
   cover that" (a reply the app already knows how to show), and the
   rejection is written down in two places so it can be read later:
     1. the server's log (a line called answer_rejected)
     2. the database table "recent_errors", which is what the Health page's
        "Recent errors" list reads
   The four rules, by the name each one has in the log:
     too_long        the answer is longer than the app ever asks for
     link_or_markup  it has a web address, a <tag> or a [text](link)
     unknown_name    it tells the person to tap/press/open something whose
                     name is not in the text it was written from, or puts
                     a name in quotes or bold that is not there
     (the fourth rule, "the answer names a real source", lives in
      splitSource in answer.js, which was there before this file)
   These checks can't catch every wrong claim; they catch the ones they can
   see for certain. When in doubt about a name they let it through.
   ===================================================================== */

import { db } from '../db/client.js';
import { recentErrors } from '../db/schema.js';
import { log } from './log.js';

// The longest answer let through (the AI is asked for about 220 words' worth of tokens at most)
export const MAX_ANSWER_CHARS = 1000;

// A web address, a tag like <b>, or a markdown link like [text](address)
const LINK_OR_MARKUP = /https?:\/\/|www\.|<\/?[a-z][^>]*>|\[[^\]]+\]\([^)]+\)/i;

// A name that follows a word like "tap" or "open": starts with a capital letter, up to four words long
// ("Tap the Scan button" gives "Scan"; "Tap Create QR code" gives "Create QR code")
// (the verb may start a sentence, so its first letter can be a capital)
const ACTION_NAME = /\b(?:[Tt]ap|[Pp]ress|[Cc]lick|[Cc]hoose|[Ss]elect|[Oo]pen|[Pp]ick)\s+(?:the\s+)?([A-Z][\w'’+-]*(?:\s+[A-Z][\w'’+-]*){0,3})/g;

// A name in "double quotes", “curly quotes” or **bold**
const QUOTED_NAME = /["“]([^"”]{2,40})["”]|\*\*([^*]{2,40})\*\*/g;

// Lower case, with the odd curly apostrophes made plain, so names can be compared
const plain = (text) => String(text).toLowerCase().replace(/[’‘]/g, "'");

// Is this name somewhere in the text the answer was written from?
const isThere = (name, source) => source.includes(plain(name).trim());

// Look at one answer. "pieces" are the [{ title, body }] it was written from.
// Gives back null when the answer is fine, or { rule, detail } for the first rule it breaks.
export function checkAnswer(answer, pieces) {
  if (answer.length > MAX_ANSWER_CHARS) return { rule: 'too_long', detail: `${answer.length} characters` };

  const markup = LINK_OR_MARKUP.exec(answer);
  if (markup) return { rule: 'link_or_markup', detail: markup[0] };

  // Every title and body the answer was allowed to use, as one block of plain text
  const source = plain(pieces.map((p) => `${p.title}\n${p.body}`).join('\n'));
  for (const found of answer.matchAll(ACTION_NAME)) {
    if (!isThere(found[1], source)) return { rule: 'unknown_name', detail: found[1] };
  }
  for (const found of answer.matchAll(QUOTED_NAME)) {
    const name = found[1] ?? found[2];
    if (!isThere(name, source)) return { rule: 'unknown_name', detail: name };
  }
  return null;
}

// Write down that an answer was thrown away. "where" says which feature ('help' or 'rules').
// It never throws: a problem with the record must not break the reply the person is waiting for.
export async function recordRejection(where, question, problem) {
  log.warn('answer_rejected', {
    feature: where, rule: problem.rule, detail: problem.detail,
    question: String(question).slice(0, 100),
    action: 'the answer was not shown; the person was told it is not covered',
  });
  try {
    // The database row keeps no question text (a person may type anything); just which rule fired and on what
    await db().insert(recentErrors).values({ route: `${where}-answer`, message: `answer rejected (${problem.rule}): ${problem.detail}`.slice(0, 200) });
  } catch (err) {
    log.warn('answer_rejection_not_saved', { message: err.message });
  }
}
