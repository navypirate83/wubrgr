/* =====================================================================
   CUT THE HELP TEXT INTO CHUNKS (for searching the Help by meaning)
   Reads src/components/help/helpTopics.tsx, takes out just the words, cuts
   them into pieces ("chunks") small enough for the AI model to read, and
   saves the list in server/data/help-chunks.json (the server needs its own
   copy of the words: it can't read the app's screen files).

   Run this after changing the Help:   node scripts/help-chunks.mjs
   (A test fails if the Help was changed and this wasn't run.)

   Nothing here goes over the internet or touches a database.
   ===================================================================== */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// "@babel/parser" reads code and hands back its parts, so we never have to guess with text matching
import { parse } from '@babel/parser';

// The project's main folder (one up from this script), and the two files used
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELP_FILE = path.join(root, 'src/components/help/helpTopics.tsx');
export const CHUNKS_FILE = path.join(root, 'server/data/help-chunks.json');

// A chunk is kept under this many words, so it fits the model's limit (512 "tokens") with room to spare
const MAX_WORDS = 220;
// The pieces of the Help that start a new paragraph
const BLOCKS = new Set(['P', 'Bullet', 'Step']);
// Names used inside the Help text, and the words they stand for
const NAMES = { WEBSITE: 'wubrgr.navypirate83.com' };

// Join typed lines the way the screen does: spaces at the line breaks are dropped, and the lines
// are joined with one space
function typedText(raw) {
  const lines = raw.split(/\r?\n/);
  return lines.map((line, i) => {
    let out = line;
    if (i > 0) out = out.trimStart();
    if (i < lines.length - 1) out = out.trimEnd();
    return out;
  }).filter((line) => line !== '').join(' ');
}

// Gather the words of one piece of Help, as a list of paragraphs
function paragraphs(piece) {
  const out = [''];
  const add = (text) => { out[out.length - 1] += text; };

  // Go through the piece and everything inside it, collecting words
  (function walk(node) {
    if (node.type === 'JSXText') return add(typedText(node.value));
    if (node.type === 'StringLiteral') return add(node.value);
    if (node.type === 'JSXExpressionContainer') return walk(node.expression);   // something in { }
    if (node.type === 'JSXEmptyExpression') return undefined;                   // a comment
    if (node.type === 'Identifier' && NAMES[node.name]) return add(NAMES[node.name]);
    if (node.type === 'JSXFragment') return node.children.forEach(walk);        // <> ... </>
    if (node.type === 'JSXElement') {                                           // <Strong>, <P> and friends
      if (node.openingElement.selfClosing) return undefined;
      const newParagraph = BLOCKS.has(node.openingElement.name.name);
      if (newParagraph) out.push('');
      node.children.forEach(walk);
      if (newParagraph) out.push('');
      return undefined;
    }
    // Anything unexpected stops the script, so no words are ever dropped without anyone noticing
    throw new Error(`Don't know how to read a ${node.type} on line ${node.loc.start.line} of the Help file`);
  })(piece);

  return out.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Pack paragraphs into chunks: start a new chunk when the next paragraph won't fit.
// A paragraph that is too long on its own is cut between sentences.
function pack(parts) {
  const words = (s) => s.split(' ').length;
  const small = parts.flatMap((p) => (words(p) <= MAX_WORDS ? [p] : p.split(/(?<=[.!?])\s+/)));
  const chunks = [];
  let now = '';
  for (const piece of small) {
    if (now && words(now) + words(piece) > MAX_WORDS) { chunks.push(now); now = ''; }
    now = now ? `${now} ${piece}` : piece;
  }
  if (now) chunks.push(now);
  return chunks;
}

// Read the Help file and give back every chunk. Each one says which topic and section it came from,
// so a search result can open the right spot, and so the private topics (PRISM, Admin) can be kept
// from people who don't have those rights.
export function buildChunks() {
  const tree = parse(readFileSync(HELP_FILE, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });

  // One setting of a topic or section, such as its title
  const prop = (object, name) => object.properties.find((p) => p.key?.name === name)?.value;

  // Find the list called "helpTopics"
  const list = tree.program.body
    .map((line) => line.declaration?.declarations?.[0])
    .find((d) => d?.id?.name === 'helpTopics').init;

  const chunks = [];
  for (const topic of list.elements) {
    const topicId = prop(topic, 'id').value;
    const topicTitle = prop(topic, 'title').value;
    // The topic's opening summary counts as a piece too, followed by each of its sections
    const pieces = [
      { id: topicId, title: topicTitle, body: prop(topic, 'lead') },
      ...prop(topic, 'sections').elements.map((s) => ({ id: prop(s, 'id').value, title: prop(s, 'title').value, body: prop(s, 'body') })),
    ];
    for (const piece of pieces) {
      pack(paragraphs(piece.body)).forEach((text, i) => {
        const title = piece.id === topicId ? topicTitle : `${topicTitle}: ${piece.title}`;
        chunks.push({ topic: topicId, section: piece.id, part: i + 1, title, text });
      });
    }
  }
  return chunks;
}

// When this file is run as a command (rather than used by the test), write the list to the server's folder
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const chunks = buildChunks();
  mkdirSync(path.dirname(CHUNKS_FILE), { recursive: true });
  writeFileSync(CHUNKS_FILE, `${JSON.stringify(chunks, null, 1)}\n`);
  console.log(`${chunks.length} chunks written to server/data/help-chunks.json`);
}
