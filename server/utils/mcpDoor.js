/* =====================================================================
   THE CHAT DOOR'S TOOLS (MCP)
   MCP ("Model Context Protocol") is a standard plug that lets a chat
   assistant, like Claude, use small tools offered by a program. This file
   describes the tools WUBRG'r offers. The ones in THIS file are LOOK ONLY.
   The few that can change a deck are in utils/mcpDeckEdit.js, and they do
   nothing unless the person has switched deck editing on in the app (for the
   account AND for that deck). No tool anywhere deletes anything, renames a
   deck, flips a switch, or touches a binder or a list.
   A new set of tools is made for each request, for ONE account (the one that
   allowed the connection; see routes/mcp.js). Every lookup below is filtered
   by that account, so someone else's deck looks exactly like one that
   doesn't exist.
   Tools so far:
     search_collection  cards in the person's binders, lists and decks (by name, color, type, set, rarity, place)
     collection_value  what the cards are worth, at the person's own price choice (from the daily price files)
     read_help  the Help pages about this connection (the same words as the app's Help)
     list_decks  the person's decks (name, format, bracket, how many cards)
     get_deck    one deck's cards, by name or id, grouped by zone, with what isn't owned (and prices when asked)
     check_deck_bracket  a Commander deck's Power bracket, worked out like the app's Power bracket window
     find_deck_combos  a Commander deck's two-card combos, from the local daily list (never asks Commander Spellbook)
     deck_missing_cards, create_deck, add_deck_cards, remove_deck_cards, move_deck_cards, set_deck_commander,
     set_deck_bracket, set_deck_rules: see utils/mcpDeckEdit.js
   What a tool sends back is plain text, kept short (no prices paid, no notes,
   no picture addresses), and capped, so a huge deck can't flood the chat.
   ===================================================================== */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { cardsWithPlace, getCards, getContainer, listContainers } from '../db/collections.js';
import { colorsAsked, searchCollection } from './mcpSearch.js';
import { getSettings } from '../db/accounts.js';
import { priceFiles } from './priceFiles.js';
import { worthOf, worthText, money, priceEach, PRICE_ASK, askedPrice, standInNote } from './mcpValue.js';
import { gameChangerList } from './gameChangers.js';
import { bracketAnswer, bracketOf } from './mcpBracket.js';
import { HELP_PAGES, helpText } from './mcpHelp.js';
import { LocalComboError, localCombos, plainName } from './localCombos.js';
import { getAccess, getDeckChat, listDeckChat } from '../db/chatAccess.js';
import { connectionName } from '../db/oauth.js';
import { chatCards } from './chatCards.js';
import { auditTools } from './chatAudit.js';

import { ownMark, ownedIndex, plainCard, zoneOf } from './chatDeckEdit.js';
import { registerDeckEditTools, rulesInWords } from './mcpDeckEdit.js';
import { deckProblems, sizeNote } from './chatDeckChecks.js';

// Most decks one list shows, and most cards one deck shows
const MAX_DECKS = 200;
const MAX_CARDS = 600;

// What the assistant is told about this door when it connects
const INSTRUCTIONS = "WUBRG'r is a Magic: The Gathering collection app. These tools let you LOOK at the signed-in person's own binders, lists and decks. "
  + "You can also CHANGE a deck, but only one the person has opened to chat in WUBRG'r (Settings, Chat Assistants, Deck editing, and then the deck's own switch), and make new decks if they allow it. "
  + "You can change a deck's cards, commander and bracket, and nothing else: never its name, and never a binder or a list. Nothing is ever deleted: a card you take out moves to the deck's maybe board. "
  + "When you make a new deck, the person picks its name: ask them first, and tell them it can only be renamed in WUBRG'r itself afterwards. "
  + 'If a tool says editing is off, tell the person where to switch it on; you cannot switch it on yourself. '
  + 'When you build a deck, use only cards that were printed on paper (never online-only cards) and never banned ones; the tools refuse both and pick a paper printing with a price. '
  + "The person may be new to Magic: use plain words, explain any game term the first time (commander, color identity, banned), and before building ask what they want the deck to do, which commander (offer a few) and what they want to spend. Set the commander before adding other cards. The tools keep the format's banned list, commander colors and copy limits; when get_deck lists a problem or says cards are missing, tell them and offer to fix it. "
  + 'A deck may have rules the person set (only cards they own, only certain binders, a budget): get_deck shows them, and you should keep to them. If the person states such a limit in their own words ("only cards from my collection", "only my TMNT binder", "keep it under $100"), save it with set_deck_rules before adding cards, and change it when they ask. Basic lands are free unless they say otherwise. '
  + 'Card costs are written like {2}{W}{U}. If the person asks how to use this connection, tell them it is set up in WUBRG\'r Settings under Chat Assistants.';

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
// "cards" looks a card up by name, and "grant" is the connection's id (for the chat app's name in the change log).
export function buildMcpServer(owner, { combos = localCombos, prices = priceFiles, changers = gameChangerList, cards: cardLookup = chatCards, grant = null } = {}) {
  const server = new McpServer({ name: "wubrgr", version: '1.1.0' }, { instructions: INSTRUCTIONS });
  // Every tool made below leaves a line in the chat door's activity log (utils/chatAudit.js)
  auditTools(server, { owner, appName: async () => (grant ? connectionName(grant) : '') });
  // The tools that can change a deck (each checks the person's switches itself), and "what am I missing"
  registerDeckEditTools(server, {
    owner, findDeck, text, problem, cards: cardLookup, prices, appName: async () => (grant ? connectionName(grant) : ''),
  });

  server.registerTool('search_collection', {
    title: 'Search my cards',
    description: "Search the person's cards in their binders, lists and decks. Every filter is optional and they combine. Each result says how many copies are where; "
      + 'only binder copies are cards they own for sure (a list may be a wish list, and a deck copy is separate from a binder copy).',
    inputSchema: {
      name: z.string().max(100).optional().describe('Part of a card name'),
      colors: z.string().max(60).optional().describe('Colors the card must include, like "red", "WU" or "white and blue"; "colorless" for none'),
      type: z.string().max(60).optional().describe('Part of the type line, like "creature", "land" or "goblin"'),
      set: z.string().max(10).optional().describe('Set code, like "cmm"'),
      rarity: z.string().max(12).optional().describe('common, uncommon, rare or mythic'),
      kind: z.enum(['binder', 'list', 'deck']).optional().describe('Look only in binders, lists or decks'),
      where: z.string().max(100).optional().describe('Part of the name of one binder, list or deck'),
    },
    annotations: READ_ONLY,
  }, async (asked) => {
    const filters = { ...asked };
    if (asked.colors) {
      filters.colors = colorsAsked(asked.colors);
      if (!filters.colors) return problem(`I don't understand the colors "${asked.colors}". Use white, blue, black, red, green, colorless, or letters like WU.`);
    }
    const kinds = asked.kind ? [asked.kind] : ['binder', 'list', 'deck'];
    const cards = (await Promise.all(kinds.map((kind) => cardsWithPlace(kind, owner)))).flat();
    if (cards.length === 0) return text('There are no cards in this account yet.');
    return text(searchCollection(cards, filters));
  });

  server.registerTool('collection_value', {
    title: 'What my cards are worth',
    description: "What the person's cards are worth, with the priciest cards, at their chosen price store or at the store asked for (Card Kingdom's \"buy\" price is what the store pays). By default only binders are counted (the cards they own); "
      + 'ask for decks or lists if they want those. Uses the prices made once a day.',
    inputSchema: {
      kind: z.enum(['binder', 'list', 'deck']).optional().describe('What to count: binder (the default), list or deck'),
      where: z.string().max(100).optional().describe('Part of the name of one binder, list or deck'),
      top: z.number().int().min(1).max(10).optional().describe('How many of the priciest cards to show (5 unless asked)'),
      ...PRICE_ASK,
    },
    annotations: READ_ONLY,
  }, async ({ kind = 'binder', where, top, store, price: priceName }) => {
    let cards = await cardsWithPlace(kind, owner);
    // A deck's maybe board isn't part of the deck
    cards = cards.filter((card) => card.zone !== 'maybe');
    if (where) cards = cards.filter((card) => plainName(card.place).includes(plainName(where)));
    const kindWord = `${kind}s`;
    if (cards.length === 0) return text(where ? `There are no cards in a ${kind} matching "${where}".` : `There are no cards in your ${kindWord} yet.`);
    const price = askedPrice((await getSettings(owner)).settings, { store, price: priceName });
    if (price.problem) return problem(price.problem);
    const worth = await worthOf(cards, price, (code) => prices.set(code));
    if (worth.places.length === 0 && worth.unpriced === worth.copies) return problem("The price files couldn't be read just now (or none of these cards has a price). Please try again in a few minutes.");
    return text(worthText(worth, price, { kindWord: where ? `${kind} matching "${where}"` : kindWord, built: await prices.built(), top }));
  });

  server.registerTool('read_help', {
    title: 'How to use this connection',
    description: "The WUBRG'r Help about chat assistants: how to connect, what can be asked, what can and can't be seen, how the person lets it change a deck, and how to disconnect or fix problems. Use it when the person asks how to use this.",
    inputSchema: { page: z.enum(Object.keys(HELP_PAGES)).optional().describe('connect, ask, privacy, edit (letting it change a deck) or problems (all of them if left out)') },
    annotations: READ_ONLY,
  }, async ({ page }) => {
    const words = helpText(page);
    return words ? text(words) : problem("The Help couldn't be read just now.");
  });

  server.registerTool('list_decks', {
    title: 'List my decks',
    description: "List the person's decks: name, format, bracket (if set), how many cards each has, and which ones the person has opened to changes from chat. Use it first to find a deck's name.",
    annotations: READ_ONLY,
  }, async () => {
    const [{ rows, total, counts }, access, chat] = await Promise.all([listContainers('deck', owner, { skip: 0, limit: MAX_DECKS }), getAccess(owner), listDeckChat(owner)]);
    const editing = access.deckEditing
      ? `Deck editing is on: you can change the decks marked "chat can change it"${access.newDecks ? ', and make new decks' : ' (making new decks is off)'}.`
      : "Deck editing is off: you can look at every deck but change none. The person can switch it on in WUBRG'r Settings, Chat Assistants.";
    if (total === 0) return text(`There are no decks in this account yet.\n${editing}`);
    const lines = rows.map((row) => `- ${row.name}${deckLabel(row) ? ` (${deckLabel(row)})` : ''}: ${counts.get(row.id) ?? 0} cards${access.deckEditing && chat.get(row.id)?.editable ? '; chat can change it' : ''}`);
    const more = total > rows.length ? `\n(Showing the first ${rows.length} of ${total} decks.)` : '';
    return text(`${total} deck${total === 1 ? '' : 's'}:\n${lines.join('\n')}${more}\n\n${editing}`);
  });

  server.registerTool('get_deck', {
    title: 'Show a deck',
    description: "Show one deck's cards, grouped as commander, main deck, sideboard and maybe board. Give the deck's name (or its id from list_decks). "
      + 'A card the person does not own is marked [not owned] (going by their binders), and one they own only as another printing [owned as another printing]. '
      + "It also says whether you may change this deck and the rules the person set for it. Ask for prices to get each card's price and the deck's total; name a store to price it there.",
    inputSchema: {
      deck: z.string().min(1).max(200).describe("The deck's name (capital letters don't matter) or its id"),
      prices: z.boolean().optional().describe("true to add each card's price and the deck's total, at the person's own price choice"),
      ...PRICE_ASK,
    },
    annotations: READ_ONLY,
  }, async ({ deck: wanted, prices: asked = false, store, price: priceName }) => {
    // Naming a store or a price means prices are wanted
    const withPrices = asked || store !== undefined || priceName !== undefined;
    const found = await findDeck(owner, wanted);
    if (found.problem) return problem(found.problem);
    const cards = await getCards('deck', found.deck.id);
    // What the person owns (their binders), the deck's switch and rules, and (when asked) the prices
    const [held, binderRows, access, chat] = await Promise.all([
      cardsWithPlace('binder', owner), listContainers('binder', owner, { skip: 0, limit: 500 }), getAccess(owner), getDeckChat(owner, found.deck.id),
    ]);
    const owned = ownedIndex(held);
    const mark = (card) => ({ no: ' [not owned]', other: ' [owned as another printing]', yes: '' })[ownMark(card, owned)];
    let priceNote = () => '';
    let totalLine = null;
    if (withPrices) {
      const price = askedPrice((await getSettings(owner)).settings, { store, price: priceName });
      if (price.problem) return problem(price.problem);
      const each = await priceEach(cards, price, (code) => prices.set(code), (name) => cardLookup.byName(name));
      priceNote = (card) => (each(card) === null ? '' : ` ${money(each(card), price.currency)}`);
      const counted = cards.map(plainCard).filter((card) => zoneOf(card) !== 'maybe');
      const sum = (list) => Math.round(list.reduce((n, card) => n + (each(card) ?? 0) * card.count, 0) * 100) / 100;
      const toBuy = counted.filter((card) => ownMark(card, owned) === 'no');
      totalLine = `Deck total: ${money(sum(counted), price.currency)} (${price.label}; the maybe board is not counted). Cards not owned: ${money(sum(toBuy), price.currency)}.`;
      const standIns = counted.filter((card) => each(card) !== null && each.standIn(card)).reduce((n, card) => n + card.count, 0);
      if (standIns > 0) totalLine += ` ${standInNote(standIns, price)}`;
    }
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
        out.push(`${cardLine(card)}${priceNote(card)}${mark(card)}`);
        shown += 1;
      }
    }
    if (shown < cards.length) out.push('', `(Showing the first ${shown} of ${cards.length} different cards.)`);
    if (totalLine) out.push('', totalLine);
    // What stands between this deck and a playable one, in plain words
    const size = sizeNote(found.deck.format, cards);
    if (size) out.push('', size);
    try {
      const wrong = deckProblems(found.deck.format, cards, await cardLookup.facts(cards.map((card) => card.name)));
      if (wrong.length > 0) out.push('', 'These cards break a deck-building rule (tell the person, and offer a replacement):', ...wrong.slice(0, 100));
    } catch {
      out.push('', "The banned list and card colors couldn't be checked just now.");
    }
    const mayChange = access.deckEditing && chat.editable;
    out.push('', mayChange
      ? 'You may change this deck (cards, commander and bracket). A card you take out moves to its maybe board.'
      : "This deck is look only. The person can open it to changes from chat in WUBRG'r (Settings, Chat Assistants).");
    if (mayChange || Object.keys(chat.rules ?? {}).length > 0) out.push(`Rules the person set for chat: ${rulesInWords(chat.rules, new Map(binderRows.rows.map((row) => [row.id, row.name])))}`);
    return text(out.join('\n'));
  });

  server.registerTool('check_deck_bracket', {
    title: "Check a deck's Power bracket",
    description: "Work out the Power bracket (1 to 5) of one Commander deck the way the app does: the bracket the person chose, raised to the minimum set by Game Changers, "
      + "fast mana and two-card combos. Give the deck's name or id.",
    inputSchema: { deck: z.string().min(1).max(200).describe("The deck's name (capital letters don't matter) or its id") },
    annotations: READ_ONLY,
  }, async ({ deck: wanted }) => {
    const found = await findDeck(owner, wanted);
    if (found.problem) return problem(found.problem);
    if (found.deck.format !== 'commander') return problem(`"${found.deck.name}" is a ${found.deck.format} deck. Only Commander decks have brackets.`);
    const cards = await getCards('deck', found.deck.id);
    let isGameChanger;
    try { isGameChanger = await changers.check(); } catch { return problem("The Game Changers list couldn't be read just now. Please try again in a few minutes."); }
    // Combos: the same cards the app checks, and only when the person's "Check decks for combos" switch is on
    const { settings } = await getSettings(owner);
    let combosFound = [];
    let madeAt = null;
    let combosChecked = settings.comboCheck !== false;
    if (combosChecked) {
      const commanders = [...new Set(cards.filter((card) => card.zone === 'command').map((card) => card.name))];
      const main = [...new Set(cards.filter((card) => (card.zone ?? null) === null).map((card) => card.name))];
      try {
        ({ combos: combosFound, madeAt } = await combos.twoCardCombos(commanders, [...main, ...commanders]));
      } catch (err) {
        if (!(err instanceof LocalComboError)) throw err;
        combosChecked = false;
      }
    }
    const result = bracketOf({ cards, chosen: found.deck.bracket, isGameChanger, combos: combosFound.length });
    const comboLines = combosFound.map((combo) => `  - ${combo.cards.join(' + ')} (https://commanderspellbook.com/combo/${encodeURIComponent(combo.id)}/)`);
    const made = madeAt ? new Date(madeAt).toISOString().slice(0, 10) : 'unknown date';
    return text(bracketAnswer(found.deck.name, result, { comboLines, combosChecked, credit: `Combos come from Commander Spellbook (https://commanderspellbook.com/), list made ${made}.` }));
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
