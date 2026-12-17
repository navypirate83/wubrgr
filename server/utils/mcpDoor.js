/* =====================================================================
   THE CHAT DOOR'S TOOLS (MCP)
   MCP ("Model Context Protocol") is a standard plug that lets a chat
   assistant, like Claude, use small tools offered by a program. This file
   describes the tools WUBRG'r offers. Every one of them is LOOK ONLY: there is
   no tool that adds, changes or deletes anything.
   A new set of tools is made for each request, for ONE account (the one that
   allowed the connection; see routes/mcp.js). Every lookup below is filtered
   by that account, so someone else's deck looks exactly like one that
   doesn't exist.
   Tools so far:
     list_decks  the person's decks (name, format, bracket, how many cards)
     get_deck    one deck's cards, by name or id, grouped by zone
     find_deck_combos  a Commander deck's two-card combos, from the local daily list (never asks Commander Spellbook)
   What a tool sends back is plain text, kept short (no prices paid, no notes,
   no picture addresses), and capped, so a huge deck can't flood the chat.
   ===================================================================== */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getCards, getContainer, listContainers } from '../db/collections.js';
import { LocalComboError, localCombos } from './localCombos.js';

// Most decks one list shows, and most cards one deck shows
const MAX_DECKS = 200;
const MAX_CARDS = 600;

// What the assistant is told about this door when it connects
const INSTRUCTIONS = "WUBRG'r is a Magic: The Gathering collection app. These tools let you LOOK at the signed-in person's own decks. "
  + 'They cannot change anything. Card costs are written like {2}{W}{U}. If the person asks how to use this connection, tell them it is set up in WUBRG\'r Settings under Chat Assistants.';

// Every tool here only reads, and only about the one account
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

// A plain-text answer
const text = (value) => ({ content: [{ type: 'text', text: value }] });
// A plain-text problem (the assistant sees it and can tell the person)
const problem = (value) => ({ content: [{ type: 'text', text: value }], isError: true });

// The deck's format and bracket in words: "Commander, bracket 3"
function deckLabel(deck) {
  return [deck.format, deck.bracket !== null && deck.bracket !== undefined ? `bracket ${deck.bracket}` : null].filter(Boolean).join(', ');
}

// One card as a line of text: "3x Sol Ring {1} - Artifact"
function cardLine(card) {
  const cost = card.manaCost ? ` ${card.manaCost}` : '';
  const type = card.typeLine ? ` - ${card.typeLine}` : '';
  return `${card.count}x ${card.name}${cost}${type}`;
}

// Find one of this account's decks by its id or by its name (capital letters don't matter).
// Gives { deck } or { problem } (what to tell the person: not found, or which names it could be).
async function findDeck(owner, wanted) {
  const query = wanted.trim();
  if (/^[0-9a-f]{24}$/.test(query)) {
    const byId = await getContainer('deck', owner, query);
    if (byId) return { deck: byId };
  }
  const { rows } = await listContainers('deck', owner, { skip: 0, limit: MAX_DECKS });
  const lower = query.toLowerCase();
  const exact = rows.filter((row) => row.name.toLowerCase() === lower);
  if (exact.length === 1) return { deck: exact[0] };
  const near = exact.length > 1 ? exact : rows.filter((row) => row.name.toLowerCase().includes(lower));
  if (near.length === 1) return { deck: near[0] };
  if (near.length > 1) return { problem: `More than one deck matches "${query}": ${near.map((row) => row.name).join('; ')}. Ask for one by its full name.` };
  return { problem: `No deck called "${query}". Use list_decks to see the names.` };
}

// The combos of one deck as text, with the credit Commander Spellbook asks for
function comboText(deckName, found, madeAt) {
  const made = madeAt ? new Date(madeAt).toISOString().slice(0, 10) : 'unknown date';
  const credit = `Combos come from Commander Spellbook (https://commanderspellbook.com/), list made ${made}. They are written by its community, so they can be wrong or out of date.`;
  if (found.length === 0) return `${deckName}: no two-card combos found, so this deck can be Bracket 1 to 3 as far as combos go.\n\n${credit}`;
  const lines = found.map((combo) => `- ${combo.cards.join(' + ')}${combo.produces.length > 0 ? `: ${combo.produces.join('; ')}` : ''} (https://commanderspellbook.com/combo/${encodeURIComponent(combo.id)}/)`);
  return `${deckName}: ${found.length} two-card combo${found.length === 1 ? '' : 's'} found, so this deck is Bracket 4 or higher.\n${lines.join('\n')}\n\n${credit}`;
}

// The set of tools for ONE account. "combos" is the local combo list (the tests give a fake one).
export function buildMcpServer(owner, { combos = localCombos } = {}) {
  const server = new McpServer({ name: "wubrgr", version: '1.0.0' }, { instructions: INSTRUCTIONS });

  server.registerTool('list_decks', {
    title: 'List my decks',
    description: "List the person's decks: name, format, bracket (if set) and how many cards each has. Use it first to find a deck's name.",
    annotations: READ_ONLY,
  }, async () => {
    const { rows, total, counts } = await listContainers('deck', owner, { skip: 0, limit: MAX_DECKS });
    if (total === 0) return text('There are no decks in this account yet.');
    const lines = rows.map((row) => `- ${row.name}${deckLabel(row) ? ` (${deckLabel(row)})` : ''}: ${counts.get(row.id) ?? 0} cards`);
    const more = total > rows.length ? `\n(Showing the first ${rows.length} of ${total} decks.)` : '';
    return text(`${total} deck${total === 1 ? '' : 's'}:\n${lines.join('\n')}${more}`);
  });

  server.registerTool('get_deck', {
    title: 'Show a deck',
    description: "Show one deck's cards, grouped as commander, main deck, sideboard and maybe board. Give the deck's name (or its id from list_decks).",
    inputSchema: { deck: z.string().min(1).max(200).describe("The deck's name (capital letters don't matter) or its id") },
    annotations: READ_ONLY,
  }, async ({ deck: wanted }) => {
    const found = await findDeck(owner, wanted);
    if (found.problem) return problem(found.problem);
    const cards = await getCards('deck', found.deck.id);
    // Group by zone (a card with no zone is in the main deck)
    const zones = [['command', 'Commander'], [null, 'Main deck'], ['side', 'Sideboard'], ['maybe', 'Maybe board']];
    const total = cards.reduce((sum, card) => sum + card.count, 0);
    const out = [`${found.deck.name}${deckLabel(found.deck) ? ` (${deckLabel(found.deck)})` : ''}: ${total} cards`];
    let shown = 0;
    for (const [zone, label] of zones) {
      const inZone = cards.filter((card) => (card.zone ?? null) === zone);
      if (inZone.length === 0) continue;
      out.push('', `${label} (${inZone.reduce((sum, card) => sum + card.count, 0)}):`);
      for (const card of inZone) {
        if (shown >= MAX_CARDS) break;
        out.push(cardLine(card));
        shown += 1;
      }
    }
    if (shown < cards.length) out.push('', `(Showing the first ${shown} of ${cards.length} different cards.)`);
    return text(out.join('\n'));
  });

  server.registerTool('find_deck_combos', {
    title: "Find a deck's two-card combos",
    description: "List the two-card combos in one Commander deck (the kind Commander Brackets 1 to 3 do not allow). Give the deck's name or id. "
      + 'It looks in a list kept on the server and is made once a day from Commander Spellbook, so it is quick and may be up to a day old.',
    inputSchema: { deck: z.string().min(1).max(200).describe("The deck's name (capital letters don't matter) or its id") },
    annotations: READ_ONLY,
  }, async ({ deck: wanted }) => {
    const found = await findDeck(owner, wanted);
    if (found.problem) return problem(found.problem);
    if (found.deck.format !== 'commander') return problem(`"${found.deck.name}" is a ${found.deck.format} deck. The combo check is for Commander decks.`);
    const cards = await getCards('deck', found.deck.id);
    // The same cards the app checks: the commander(s), and the main deck (not the sideboard or maybe board)
    const commanders = [...new Set(cards.filter((card) => card.zone === 'command').map((card) => card.name))];
    const main = [...new Set(cards.filter((card) => (card.zone ?? null) === null).map((card) => card.name))];
    try {
      const result = await combos.twoCardCombos(commanders, [...main, ...commanders]);
      return text(comboText(found.deck.name, result.combos, result.madeAt));
    } catch (err) {
      if (err instanceof LocalComboError) return problem("The combo list hasn't loaded on the server yet. Please try again in a few minutes.");
      throw err;
    }
  });

  return server;
}
