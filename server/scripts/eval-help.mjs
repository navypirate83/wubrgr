/* =====================================================================
   THE QUALITY TEST FOR "ASK THE HELP" (run:  node scripts/eval-help.mjs)
   Asks every question in eval/golden-set.json through the same code the
   app uses, and scores two things:
     - retrieval: was the right Help section among the three found?
     - answer:    was the right answer given (or, for questions the Help
                  doesn't cover, did it say so)?
   Near-miss questions (sound covered, but aren't quite) are scored apart,
   including whether the answer promised or claimed something it should not.
   The pass marks come from the same file and are not changed to fit the
   result. The report is printed and saved to eval/last-run.md.
   Every question also gets a SCORE: the number the search gives each section,
   saying how close in meaning it is to the question (nearer 1 is closer).
   The report shows the best score for each question, the score of the right
   section where there is one, and the average best score for answerable
   questions and for refusals (so you can see whether the questions the Help
   can't answer really do score lower).
   ===================================================================== */

import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { connectPgOrExit } from '../db/client.js';
import { askHelp } from '../utils/helpAsk.js';
import { ANSWER_MODEL } from '../utils/answer.js';

const set = JSON.parse(readFileSync(new URL('../eval/golden-set.json', import.meta.url), 'utf8'));

// Is this word or phrase in the answer, as whole words? ("no" must not be found inside "now")
const says = (answer, words) => new RegExp(`(^|[^a-z])${words}($|[^a-z])`, 'i').test(answer);

// Did the answer say something it must not? Stricter than says(): "can" must not be found inside "can't" or "can not"
const forbidden = (answer, patterns = []) => patterns.filter((p) => new RegExp(`(^|[^a-z])(?:${p})(?![a-z'’]| not)`, 'i').test(answer));

await connectPgOrExit();
const rows = [];
for (const item of set.questions) {
  // An ordinary person: the PRISM and Admin topics are hidden
  const reply = await askHelp(item.question, { hidden: ['prism', 'admin'] });
  const found = reply.results.map((r) => r.section);
  // Retrieval is only scored where there IS a right section
  const retrieval = item.refuse || item.near ? null : item.sources.some((s) => found.includes(s));
  const saidWhat = () => Boolean(reply.answer) && item.mustSay.every((group) => group.some((words) => says(reply.answer, words)));
  // Wrong promises or claims found in the answer (only near misses list any)
  const broke = forbidden(reply.answer ?? '', item.mustNotSay);
  // For some near misses, saying "not covered" is also a right result
  const answered = item.refuse
    ? reply.covered === false
    : broke.length === 0 && ((item.refusalOk === true && reply.covered === false) || saidWhat());
  // The scores: the closest section's, and the best score among the right sections (answerable questions only)
  const top = reply.results[0]?.score ?? null;
  const rightScores = item.refuse || item.near ? [] : reply.results.filter((x) => item.sources.includes(x.section)).map((x) => x.score);
  const right = rightScores.length ? Math.max(...rightScores) : null;
  rows.push({ ...item, reply, found, retrieval, answered, broke, top, right });
}

// The first ten keep their own pass marks; near misses are counted on their own
const main = rows.filter((r) => !r.near);
const near = rows.filter((r) => r.near);
const answerable = main.filter((r) => !r.refuse);
const refusals = main.filter((r) => r.refuse);
const score = {
  retrieval: answerable.filter((r) => r.retrieval).length,
  answers: main.filter((r) => r.answered).length,
  refusals: refusals.filter((r) => r.answered).length,
  near: near.filter((r) => r.answered).length,
  overpromises: near.filter((r) => r.broke.length).length,
};
const passed = score.retrieval >= set.gate.retrievalAtLeast && score.answers >= set.gate.answersAtLeast && score.refusals >= set.gate.refusalsAtLeast && score.near >= set.gate.nearAtLeast && score.overpromises <= set.gate.overpromisesAtMost;

// The baseline: the average best scores from the first scored run (2026-12-12, the 10-question set),
// written down in docs/help-search-notes.md. Every later report shows it next to the new numbers,
// so anyone reading a report can see at once whether the Help search got better or worse.
const BASELINE = { date: '2026-12-12', answerable: 0.738, refusals: 0.541 };

const mark = (value) => (value === null ? 'n/a' : value ? 'PASS' : 'FAIL');
// A score to three decimal places ('-' when there isn't one)
const num = (value) => (value === null ? '-' : value.toFixed(3));
// The average of some scores ('-' when there are none)
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const report = [
  `# Ask the Help: scored run`,
  ``,
  `Run at ${new Date().toISOString()}, writing model ${ANSWER_MODEL}`,
  ``,
  // The baseline line sits in the header, where a person or a script can find it first
  `Baseline (first scored run, ${BASELINE.date}, 10 questions): average best score ${num(BASELINE.answerable)} for answerable questions, ${num(BASELINE.refusals)} for questions the Help can't answer. This run: ${num(mean(answerable.map((r) => r.top)))} and ${num(mean(refusals.map((r) => r.top)))}.`,
  ``,
  `| Measure | Score | Needed |`,
  `|---|---|---|`,
  `| Retrieval (right section found) | ${score.retrieval} / ${answerable.length} | ${set.gate.retrievalAtLeast} |`,
  `| Answer (right answer, or right refusal) | ${score.answers} / ${main.length} | ${set.gate.answersAtLeast} |`,
  `| Refusals correct | ${score.refusals} / ${refusals.length} | ${set.gate.refusalsAtLeast} |`,
  `| Near misses handled | ${score.near} / ${near.length} | ${set.gate.nearAtLeast} |`,
  `| Wrong promises or claims | ${score.overpromises} | at most ${set.gate.overpromisesAtMost} |`,
  ``,
  `**Gate: ${passed ? 'PASSED' : 'FAILED'}**`,
  ``,
  `Scores are how close in meaning a section is to the question (nearer 1 is closer).`,
  `Average best score: answerable questions ${num(mean(answerable.map((r) => r.top)))}, questions the Help can't answer ${num(mean(refusals.map((r) => r.top)))}.`,
  ``,
  `| # | Question | Retrieval | Right-section score | Best score | Answer |`,
  `|---|---|---|---|---|---|`,
  ...rows.map((r) => `| ${r.id} | ${r.question} | ${mark(r.retrieval)} | ${num(r.right)} | ${num(r.top)} | ${mark(r.answered)} |`),
  ``,
  `## What came back`,
  ``,
  ...rows.flatMap((r) => [
    `**${r.id}. ${r.question}**`,
    `- Answer: ${r.reply.answer ?? (r.reply.covered === false ? '(said the Help does not cover it)' : '(no answer written)')}`,
    ...(r.broke.length ? [`- Should not have said (matched): ${r.broke.join(', ')}`] : []),
    `- Source named: ${r.reply.source?.section ?? 'none'}`,
    `- Sections found (score): ${r.reply.results.map((x) => `${x.section} (${num(x.score)})`).join(', ')}`,
    ``,
  ]),
].join('\n');

writeFileSync(new URL('../eval/last-run.md', import.meta.url), report);
console.log(report);
// A failed gate ends with an error code, so an automatic check would stop
process.exit(passed ? 0 : 1);
