# Help search: chunk settings, scores and spot-check

Notes so the numbers live here and not only in the code. Measured on 2026-12-12 from `server/data/help-chunks.json` and `server/eval/last-run.md`.

## Chunk settings

The Help text is cut into pieces ("chunks") before it is turned into numbers for searching (`scripts/help-chunks.mjs`).

| Setting | Value |
|---|---|
| Longest a chunk may be | 220 words (`MAX_WORDS`), so it fits the number-making model's 512-token limit with room to spare |
| Overlap between chunks | none |
| Where chunks break | at paragraph edges (a paragraph, a bullet or a step starts a new piece); a paragraph that is over 220 words on its own is cut between sentences, never in the middle of one |
| Result today | 150 chunks from 83 Help sections |
| Sizes | longest 220 words, shortest 7, average 141, none over 220 |
| Number-making model | `@cf/baai/bge-small-en-v1.5` (384 numbers per chunk) |
| Answer-writing model | `@cf/mistralai/mistral-small-3.1-24b-instruct` |

The chunk count changes whenever the Help text changes. A test fails if the Help was changed and the chunk file wasn't rebuilt.

## What the score means

Every search result carries a score: how close in meaning the section is to the question (nearer 1 is closer). The server already sends it (`POST /help-search` gives `score` for each section), and the scored test report now shows it for every question.

From the run on 2026-12-12 (golden set of 10 questions, 7 answerable, 3 the Help can't answer):

- Average best score, answerable questions: **0.738**
- Average best score, questions the Help can't answer: **0.541**
- Lowest score for a right answer: 0.630. Highest score for a question it can't answer: 0.571. So the two groups don't overlap, but the gap is small, so 10 questions is a baseline and not proof.

## Spot-check

"How do I delete a binder?" finds the section on deleting a binder as its closest result, with a score of **0.846**, and the written answer names that section as its source. "How do I cook rice?" scores only **0.552** at best, and the Help says it doesn't cover it.

## Magic rules search

The Magic rules search (the switch under the Help box) has no chunks and no stored numbers. It looks rules up live through an outside MCP server (mtg-oracle), so there are no chunk settings or scores for it.

## Hours on the Course 2 build

About **120 hours** (the owner's own rough figure). This is the "before" that later builds are measured against.
