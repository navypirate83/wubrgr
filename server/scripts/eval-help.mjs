/* =====================================================================
   THE QUALITY TEST FOR "ASK THE HELP" (run:  node scripts/eval-help.mjs)
   Asks every question in eval/golden-set.json through the same code the
   app uses, and scores two things:
     - retrieval: was the right Help section among the three found?
     - answer:    was the right answer given (or, for questions the Help
                  doesn't cover, did it say so)?
   The pass marks come from the same file and are not changed to fit the
   result. The report is printed and saved to eval/last-run.md.
   ===================================================================== */

import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { connectPgOrExit } from '../db/client.js';
import { askHelp } from '../utils/helpAsk.js';
import { ANSWER_MODEL } from '../utils/answer.js';

const set = JSON.parse(readFileSync(new URL('../eval/golden-set.json', import.meta.url), 'utf8'));

// Is this word or phrase in the answer, as whole words? ("no" must not be found inside "now")
const says = (answer, words) => new RegExp(`(^|[^a-z])${words}($|[^a-z])`, 'i').test(answer);

await connectPgOrExit();
const rows = [];
for (const item of set.questions) {
  // An ordinary person: the PRISM and Admin topics are hidden
  const reply = await askHelp(item.question, { hidden: ['prism', 'admin'] });
  const found = reply.results.map((r) => r.section);
  // Retrieval is only scored where there IS a right section
  const retrieval = item.refuse ? null : item.sources.some((s) => found.includes(s));
  const answered = item.refuse
    ? reply.covered === false
    : Boolean(reply.answer) && item.mustSay.every((group) => group.some((words) => says(reply.answer, words)));
  rows.push({ ...item, reply, found, retrieval, answered });
}

const answerable = rows.filter((r) => !r.refuse);
const refusals = rows.filter((r) => r.refuse);
const score = {
  retrieval: answerable.filter((r) => r.retrieval).length,
  answers: rows.filter((r) => r.answered).length,
  refusals: refusals.filter((r) => r.answered).length,
};
const passed = score.retrieval >= set.gate.retrievalAtLeast && score.answers >= set.gate.answersAtLeast && score.refusals >= set.gate.refusalsAtLeast;

const mark = (value) => (value === null ? 'n/a' : value ? 'PASS' : 'FAIL');
const report = [
  `# Ask the Help: scored run`,
  ``,
  `Run at ${new Date().toISOString()}, writing model ${ANSWER_MODEL}`,
  ``,
  `| Measure | Score | Needed |`,
  `|---|---|---|`,
  `| Retrieval (right section found) | ${score.retrieval} / ${answerable.length} | ${set.gate.retrievalAtLeast} |`,
  `| Answer (right answer, or right refusal) | ${score.answers} / ${rows.length} | ${set.gate.answersAtLeast} |`,
  `| Refusals correct | ${score.refusals} / ${refusals.length} | ${set.gate.refusalsAtLeast} |`,
  ``,
  `**Gate: ${passed ? 'PASSED' : 'FAILED'}**`,
  ``,
  `| # | Question | Retrieval | Answer |`,
  `|---|---|---|---|`,
  ...rows.map((r) => `| ${r.id} | ${r.question} | ${mark(r.retrieval)} | ${mark(r.answered)} |`),
  ``,
  `## What came back`,
  ``,
  ...rows.flatMap((r) => [
    `**${r.id}. ${r.question}**`,
    `- Answer: ${r.reply.answer ?? (r.reply.covered === false ? '(said the Help does not cover it)' : '(no answer written)')}`,
    `- Source named: ${r.reply.source?.section ?? 'none'}`,
    `- Sections found: ${r.found.join(', ')}`,
    ``,
  ]),
].join('\n');

writeFileSync(new URL('../eval/last-run.md', import.meta.url), report);
console.log(report);
// A failed gate ends with an error code, so an automatic check would stop
process.exit(passed ? 0 : 1);
