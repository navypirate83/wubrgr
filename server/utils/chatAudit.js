/* =====================================================================
   WRITING THE CHAT DOOR'S ACTIVITY LOG (the lines themselves: db/chatAudit.js)
   The chat door's tools are made fresh for each request (utils/mcpDoor.js).
   "auditTools" wraps every tool as it is registered, so EVERY tool call
   leaves a line, with no tool having to remember to write one:
   - the tool answered with a problem, or crashed: a "refused" line
   - a look-only tool answered:                     a "looked" line
   - a changing tool changed a deck:                its "changed" line was already
     written inside the change itself (db/chatAccess.js addChange), so nothing
     is written here and there is never a second line
   - a changing tool answered "nothing was changed": a "refused" line
   - make-a-deck (it has no undo history to share a step with): a "changed" line
   "noteUnknownAbility" writes the line for a request for an ability that does
   not exist (like delete_deck), which the chat door turns away before any tool runs.
   Writing a line here never breaks an answer: if it fails, only the kind of
   failure goes in the server log, and the answer is still given.
   ===================================================================== */

import { clip, recordAudit, whileAsking } from '../db/chatAudit.js';
import log from './log.js';

// The first piece of text in an answer
const firstText = (result) => String(result?.content?.find((part) => part.type === 'text')?.text ?? '');

// The deck or place a request names, if it names one
const placeNamed = (input) => clip(input?.deck ?? input?.name ?? input?.where ?? '', 200);

// Write a line without ever breaking the answer
async function safely(owner, line) {
  try { await recordAudit(owner, line); } catch (err) { log.error('chat_audit_failed', { name: err?.name }); }
}

// Wrap server.registerTool so every tool leaves its line. "appName" gives the chat app's name ("Claude").
// Adds server.knowsTool(name), for turning away abilities that do not exist.
export function auditTools(server, { owner, appName }) {
  const known = new Set();
  const register = server.registerTool.bind(server);
  server.registerTool = (name, config, handler) => {
    known.add(name);
    const readOnly = config?.annotations?.readOnlyHint === true;
    return register(name, config, async (...args) => {
      // A tool with inputs is called with (inputs, extra); one without is called with (extra)
      const input = config?.inputSchema ? args[0] : {};
      const asking = { owner, ability: name, madeBy: '', changeLogged: false };
      try { asking.madeBy = await appName(); } catch { asking.madeBy = ''; }
      const line = { ability: name, madeBy: asking.madeBy, deckName: placeNamed(input) };
      let result;
      try {
        result = await whileAsking(asking, () => handler(...args));
      } catch (err) {
        await safely(owner, { ...line, what: 'The request could not be finished (a server problem). Nothing was changed.', result: 'refused' });
        throw err;
      }
      if (result?.isError) await safely(owner, { ...line, what: firstText(result), result: 'refused' });
      else if (readOnly) await safely(owner, { ...line, what: config?.title ?? name, result: 'looked' });
      else if (asking.changeLogged) { /* already written, in the same step as the change */ }
      else if (name === 'create_deck') await safely(owner, { ...line, what: firstText(result).split('\n')[0], result: 'changed' });
      else await safely(owner, { ...line, what: firstText(result), result: 'refused' });
      return result;
    });
  };
  server.knowsTool = (name) => known.has(name);
}

// A request for an ability that does not exist: write its "refused" line
export async function noteUnknownAbility(owner, ability, madeBy) {
  await safely(owner, { ability, madeBy, deckName: '', what: 'No such ability exists.', result: 'refused' });
}
