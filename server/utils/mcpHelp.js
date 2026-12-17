/* =====================================================================
   THE CHAT HELP, FOR THE CHAT DOOR'S read_help TOOL
   The Help about chat assistants is written ONCE, in the app
   (src/components/help/helpTopics.tsx, the "chat" topic). The script
   scripts/help-chunks.mjs copies its words to data/help-chunks.json for the
   Help search, and this reads them from there, so the chat and the app can't
   say different things. A test fails if the copy is out of date.
   Plain JavaScript with no database.
   ===================================================================== */

import { readFileSync } from 'node:fs';

// The five pages, by the short names the tool takes
export const HELP_PAGES = { connect: 'chat-connect', ask: 'chat-ask', privacy: 'chat-privacy', edit: 'chat-edit', problems: 'chat-problems' };

// Read the saved words once
let saved = null;
function chunks() {
  saved ??= JSON.parse(readFileSync(new URL('../data/help-chunks.json', import.meta.url), 'utf8'));
  return Array.isArray(saved) ? saved : saved.chunks;
}

// The text of one page (or all five): "" if it isn't there
export function helpText(page) {
  const wanted = page ? [HELP_PAGES[page]] : Object.values(HELP_PAGES);
  const out = [];
  for (const section of wanted) {
    const parts = chunks().filter((chunk) => chunk.section === section).sort((a, b) => a.part - b.part);
    if (parts.length > 0) out.push(`${parts[0].title.replace(/^Chat Assistants: /, '')}\n${parts.map((part) => part.text).join(' ')}`);
  }
  return out.join('\n\n');
}
