/* =====================================================================
   THE CHAT DOOR'S DECK TOOLS THAT CHANGE THINGS (and "what am I missing")
   A chat assistant may only LOOK, unless the person has switched editing on
   in the app. These tools are how it changes a deck once they have:
     create_deck          make a new, empty deck (it starts switched on)
     add_deck_cards       add cards to the main deck, sideboard or maybe board
     remove_deck_cards    take cards out: they MOVE to the maybe board
     move_deck_cards      move cards between the main deck, sideboard and maybe board
     set_deck_commander   put a card in a command zone spot (the old one moves to the maybe board, or the main deck)
     set_deck_bracket     set a Commander deck's power bracket
     set_deck_rules       the deck's rules for chat: which cards may be added, and a budget
   and one more that only looks:
     deck_missing_cards   the cards a deck needs that the binders don't have, with prices
   THE PROMISES (each one is checked on every single request, on the server):
   - Nothing changes unless the account's "Deck editing" switch is on AND
     that deck's own switch is on. A new deck needs "Deck editing" and "make
     new decks". Switching either off stops the very next change.
   - No tool here can flip a switch, delete a deck, rename one, or touch a
     binder or a list. A card taken out of a deck is moved to its maybe
     board, never thrown away.
   - Every change keeps a copy of the deck as it was just before, so the
     person can undo it in the app (routes/chatAccess.js).
   The card rules themselves are in utils/chatDeckEdit.js (no database there).
   ===================================================================== */

import { z } from 'zod';
import {
  cardsWithPlace, createContainer, deleteCards, getCards, insertCards, listContainers, setDeckBracket, touchContainer,
} from '../db/collections.js';
import { addChange, getAccess, getDeckChat, setDeckChat } from '../db/chatAccess.js';
import { uniqueViolation } from '../db/errors.js';
import { getSettings } from '../db/accounts.js';
import { roomForOneMore, saveWithinLimits } from './accountLimits.js';
import { validateDeck, validateDeckCard } from './validate.js';
import { plainName } from './localCombos.js';
import { PRICE_ASK, askedPrice, money, priceEach, standInNote } from './mcpValue.js';
import { legalRefusal } from './chatPrintChoice.js';
import { colorRefusal, commanderColors, commanderNeeds, commanderQuery, copyRefusal, deckProblems, isCommanderStyle, sizeNote } from './chatDeckChecks.js';
import {
  COMMAND_FORMATS, MAX_CARDS_PER_CALL, asCommander, cardToAdd, cardsWord, checkRules, copiesIn, countAndName, isNamed, missingCards,
  ownedIndex, pairingsOf, plainCard, poolRefusal, putCopies, readRules, ruleBreakers, ruleChangeWords, takeCopies, zoneOf,
} from './chatDeckEdit.js';

// The most cards one deck may hold (the same safety cap as routes/decks.js)
const MAX_CARDS_PER_DECK = 10000;
// The most lines of cards one answer lists
const MAX_LINES = 150;

// These tools change the person's decks (never anything outside WUBRG'r, and never by deleting)
const CHANGES = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const LOOKS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

// What the assistant is told when a switch is off (it can't turn it on itself, so it tells the person how)
export const EDITING_OFF = "Deck editing is switched off, so nothing was changed. Only the person can switch it on, in WUBRG'r: Settings, Chat Assistants, Deck editing. Tell them that; you can't switch it on from here.";
const deckOff = (name) => `"${name}" is look only, so nothing was changed. Only the person can let chat assistants change it, in WUBRG'r: open the deck and tap Chat (or Settings, Chat Assistants). Tell them that; you can't switch it on from here.`;

// The zones in words
const ZONE_WORDS = { main: 'the main deck', side: 'the sideboard', maybe: 'the maybe board' };

// Thrown inside a save when a switch was turned off in the meantime (the save is undone)
class SwitchedOff extends Error {}

// One card in a request: its name and how many copies
const cardsAsked = z.array(z.object({
  name: z.string().min(1).max(200).describe("The card's full name, like \"Sol Ring\""),
  count: z.number().int().min(1).max(99).optional().describe('How many copies (1 unless said)'),
})).min(1).max(MAX_CARDS_PER_CALL);
const deckAsked = z.string().min(1).max(200).describe("The deck's name (capital letters don't matter) or its id");

// A deck's rules for chat, in words. "binderNames" maps a binder's id to its name.
export function rulesInWords(rules, binderNames, currency = 'USD') {
  const clean = readRules(rules);
  const from = clean.pool === 'owned' ? 'only cards in your binders'
    : clean.pool === 'binders' ? `only cards in ${clean.binders.map((id) => `"${binderNames.get(id) ?? 'a deleted binder'}"`).join(', ')}`
      : 'any card';
  const basics = clean.pool === 'any' ? '' : clean.freeBasics ? " Basic lands don't count: they may always be added." : ' Basic lands count like any other card.';
  return `Cards that may be added: ${from}. Budget: ${clean.budget === null ? 'none' : `${money(clean.budget, currency)} (a guide: going over is reported, not stopped)`}.${basics}`;
}

// How many cards are where: "Main deck 98, commander 1, maybe board 3"
function sizeLine(cards) {
  const count = (zone) => cards.reduce((sum, card) => (zoneOf(card) === zone ? sum + card.count : sum), 0);
  const parts = [`Main deck ${count('main')}`];
  if (count('command') > 0) parts.push(`commander ${count('command')}`);
  if (count('side') > 0) parts.push(`sideboard ${count('side')}`);
  if (count('maybe') > 0) parts.push(`maybe board ${count('maybe')}`);
  return `${parts.join(', ')}.`;
}

/* The tools. "door" is what utils/mcpDoor.js hands over:
   owner     the account that allowed the connection
   findDeck  find one of its decks by name or id
   text, problem   how an answer and a problem are written
   cards     looks a card up by name (utils/chatCards.js)
   prices    the daily price files
   appName   gives the chat app's name ("Claude"), for the change log */
export function registerDeckEditTools(server, door) {
  const { owner, findDeck, text, problem, cards: lookup, prices, appName } = door;

  /* ---------- shared steps ---------- */

  // The deck to change, if both switches are on: { deck, chat } or { problem }
  async function deckToChange(wanted) {
    if (!(await getAccess(owner)).deckEditing) return { problem: EDITING_OFF };
    const found = await findDeck(owner, wanted);
    if (found.problem) return found;
    const chat = await getDeckChat(owner, found.deck.id);
    if (!chat.editable) return { problem: deckOff(found.deck.name) };
    return { deck: found.deck, chat };
  }

  // The person's binders (id and name) and every card in them
  async function binders() {
    const [{ rows }, held] = await Promise.all([listContainers('binder', owner, { skip: 0, limit: 500 }), cardsWithPlace('binder', owner)]);
    return { rows, held, names: new Map(rows.map((row) => [row.id, row.name])) };
  }

  // Look every asked name up once. Gives Map of the name as asked -> the card, or null (no such card).
  // Throws "trouble" when Scryfall can't be reached.
  async function lookUp(names) {
    const found = new Map();
    for (const name of names) {
      if (found.has(name)) continue;
      found.set(name, await lookup.byName(name));
    }
    return found;
  }

  // The price of one copy of each card, at the person's own price choice
  async function pricer(cards, ask) {
    const price = askedPrice((await getSettings(owner)).settings, ask);
    if (price.problem) return price;
    return { price, each: await priceEach(cards, price, (code) => prices.set(code), (name) => lookup.byName(name)) };
  }

  // The deck's total against its budget, as a sentence ('' when the deck has no budget)
  async function budgetLine(cards, rules) {
    const { budget } = readRules(rules);
    if (budget === null) return '';
    const counted = cards.filter((card) => zoneOf(card) !== 'maybe');
    const { price, each } = await pricer(counted);
    let total = 0;
    let unpriced = 0;
    let standIns = 0;
    for (const card of counted) {
      const one = each(card);
      if (one === null) unpriced += card.count;
      else total += one * card.count;
      if (one !== null && each.standIn(card)) standIns += card.count;
    }
    const noPrice = (unpriced > 0 ? ` (${cardsWord(unpriced)} with no price not counted)` : '')
      + (standIns > 0 ? ` (${cardsWord(standIns)} priced with a stand-in price)` : '');
    if (price.currency !== 'USD') return `The deck is at ${money(total, price.currency)}${noPrice}; its budget is ${money(budget, 'USD')}.`;
    return total > budget
      ? `The deck is at ${money(total, 'USD')}${noPrice}: ${money(total - budget, 'USD')} OVER its ${money(budget, 'USD')} budget. Tell the person.`
      : `The deck is at ${money(total, 'USD')}${noPrice}, within its ${money(budget, 'USD')} budget.`;
  }

  // Change a deck in ONE all-or-nothing step. "work" is handed the deck's cards (plain) and its chat state, and
  // gives { cards, summary, lines, bracket? } to save, or { lines } / { problem } when there is nothing to save.
  // The switches are read again inside the step, so switching one off stops a change that was already on its way.
  async function change(deck, work) {
    let result = null;
    let saved = null;
    const madeBy = await appName();
    try {
      const over = await saveWithinLimits(owner, async (tx) => {
        const chat = await getDeckChat(owner, deck.id, tx);
        if (!(await getAccess(owner, tx)).deckEditing || !chat.editable) throw new SwitchedOff();
        const before = (await getCards('deck', deck.id, tx)).map(plainCard);
        result = work(before, chat);
        if (result.problem || !result.summary) return;
        if (result.cards.length > MAX_CARDS_PER_DECK) { result = { problem: `A deck can hold at most ${MAX_CARDS_PER_DECK} cards.` }; return; }
        for (const card of result.cards) {
          const checked = validateDeckCard({ ...card, added: card.added instanceof Date ? card.added.toISOString() : card.added ?? undefined, zone: card.zone ?? undefined, slot: card.slot ?? undefined, extra: card.extra ?? undefined });
          if (checked.error) { result = { problem: `"${card.name}" couldn't be saved (${checked.error}). Nothing was changed.` }; return; }
        }
        await addChange(owner, deck.id, { summary: result.summary, madeBy, deckName: deck.name, before: { bracket: deck.bracket ?? null, cards: before } }, tx);
        if (result.cards !== before) {
          await deleteCards('deck', deck.id, tx);
          await insertCards('deck', owner, deck.id, result.cards.map((card, position) => ({ ...card, position })), tx);
        }
        // Note the time on the deck (with its new bracket, if that changed), so the person's devices bring the change down
        if (result.bracket !== undefined) await setDeckBracket(deck.id, result.bracket, tx);
        else await touchContainer('deck', deck.id, tx);
        saved = { cards: result.cards, rules: chat.rules };
      });
      if (over) return problem(`${over} Nothing was changed.`);
    } catch (err) {
      if (err instanceof SwitchedOff) return problem(EDITING_OFF);
      throw err;
    }
    if (result.problem) return problem(result.problem);
    const lines = [...(result.lines ?? [])];
    if (!saved) return text(['Nothing was changed.', ...lines].join('\n'));
    const budget = await budgetLine(saved.cards, saved.rules).catch(() => '');
    return text([`${result.summary} in "${deck.name}".`, ...lines, sizeLine(saved.cards), sizeNote(deck.format, saved.cards), budget, 'The person can undo this in WUBRG\'r (open the deck, Chat).'].filter(Boolean).join('\n'));
  }

  // What is needed to check colors: the facts about the deck's commander
  async function commanderFacts(deck) {
    if (!isCommanderStyle(deck.format)) return new Map();
    const cards = await getCards('deck', deck.id);
    return lookup.facts(cards.filter((card) => card.zone === 'command').map((card) => card.name));
  }

  // Why the format's colors and copy limit keep this card out of the deck, or null. "cards" is the deck so far.
  function ruleRefusal(format, cards, print, count, facts) {
    return colorRefusal(commanderColors(format, cards, facts), print)
      ?? copyRefusal(format, print.name, print, count, copiesIn(cards, print.name, ['main', 'side', 'command']));
  }

  // Find binders by the names asked. Gives { ids } or { problem }.
  function bindersNamed(asked, rows) {
    const ids = [];
    for (const wanted of asked) {
      const plain = plainName(wanted);
      const exact = rows.filter((row) => plainName(row.name) === plain);
      const near = exact.length > 0 ? exact : rows.filter((row) => plainName(row.name).includes(plain));
      if (near.length === 0) return { problem: `No binder called "${wanted}". The binders are: ${rows.map((row) => row.name).join('; ') || '(none)'}.` };
      if (near.length > 1) return { problem: `More than one binder matches "${wanted}": ${near.map((row) => row.name).join('; ')}. Use the full name.` };
      ids.push(near[0].id);
    }
    return { ids: [...new Set(ids)] };
  }

  /* ---------- making a deck ---------- */

  server.registerTool('create_deck', {
    title: 'Make a new deck',
    description: "Make a new, empty deck in the person's account. It only works when they have switched on Deck editing and \"make new decks\" in WUBRG'r Settings. "
      + 'THE PERSON PICKS THE NAME: before calling this, ask them what to call the deck (you may suggest one, but wait for their yes), and tell them that once the deck is made '
      + "its name can only be changed in WUBRG'r itself, because you cannot rename a deck. "
      + 'The new deck starts open to changes from chat, so cards can be added to it straight away with add_deck_cards.',
    inputSchema: {
      name: z.string().min(1).max(100).describe("The name the person chose or agreed to (it must not be the name of a deck they already have)"),
      format: z.string().max(30).optional().describe('The format code: commander (the usual one), standard, modern, pioneer, legacy, vintage, pauper, oathbreaker...'),
      bracket: z.number().int().min(1).max(5).optional().describe('A Commander deck\'s power bracket, 1 to 5'),
    },
    annotations: CHANGES,
  }, async ({ name, format, bracket }) => {
    const access = await getAccess(owner);
    if (!access.deckEditing) return problem(EDITING_OFF);
    if (!access.newDecks) return problem("Making new decks from chat is switched off, so nothing was made. Only the person can switch it on, in WUBRG'r: Settings, Chat Assistants.");
    const checked = validateDeck({ name, ...(format !== undefined && { format }), ...(bracket !== undefined && { bracket }) });
    if (checked.error) return problem(checked.error);
    const full = await roomForOneMore('deck', owner, 'decks', 'decks');
    if (full) return problem(full);
    let made;
    try {
      made = await createContainer('deck', owner, checked.value);
    } catch (err) {
      if (uniqueViolation(err) !== null) return problem(`There is already a deck called "${checked.value.name}". Pick another name.`);
      throw err;
    }
    await setDeckChat(owner, made.id, { editable: true, madeByChat: true });
    return text(`Made the deck "${made.name}" (${made.format}). It is empty and open to changes from chat; the person can switch that off in the deck at any time. `
      + "Tell the person: the name can now only be changed in WUBRG'r itself (open the deck there to rename it).");
  });

  /* ---------- adding cards ---------- */

  server.registerTool('add_deck_cards', {
    title: 'Add cards to a deck',
    description: 'Add cards to a deck the person has opened to changes from chat. Give full card names. Only cards that were printed on paper and are legal in the deck’s format are accepted (banned cards are refused), and a paper printing with a price is chosen. Any such card can be added unless the deck has a rule limiting it to cards '
      + 'the person owns or to chosen binders (get_deck shows the rules); a card outside the rule is refused and the others are still added. '
      + "The answer says what was added, what wasn't and why, and how the deck stands against its budget if it has one.",
    inputSchema: {
      deck: deckAsked,
      cards: cardsAsked.describe(`The cards to add (at most ${MAX_CARDS_PER_CALL} different cards in one request)`),
      to: z.enum(['main', 'side', 'maybe']).optional().describe('Where they go: main (the main deck, the usual place), side (sideboard) or maybe (the maybe board)'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, cards: asked, to = 'main' }) => {
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    let prints;
    try { prints = await lookUp(asked.map((one) => one.name)); } catch { return problem("Card names couldn't be looked up just now, so nothing was changed. Please try again in a minute."); }
    const mine = await binders();
    const everything = ownedIndex(mine.held);
    let facts;
    try { facts = await commanderFacts(found.deck); } catch { return problem("The commander couldn't be checked just now, so nothing was changed. Please try again in a minute."); }
    return change(found.deck, (before, chat) => {
      const rules = readRules(chat.rules);
      const pool = rules.pool === 'binders' ? ownedIndex(mine.held, rules.binders) : everything;
      let cards = before;
      const added = [];
      const refused = [];
      for (const one of asked) {
        const print = prints.get(one.name);
        const count = one.count ?? 1;
        if (!print) { refused.push(`${one.name}: no card with that name was found (use the full card name)`); continue; }
        const no = poolRefusal(rules, pool, print.name, count, copiesIn(cards, print.name, ['main', 'side', 'command']), to === 'maybe');
        if (no) { refused.push(`${print.name}: ${no}`); continue; }
        const illegal = legalRefusal(print, found.deck.format, count, copiesIn(cards, print.name, ['main', 'side', 'command']));
        if (illegal) { refused.push(`${print.name}: ${illegal}`); continue; }
        const offRules = to === 'maybe' ? null : ruleRefusal(found.deck.format, cards, print, count, facts);
        if (offRules) { refused.push(`${print.name}: ${offRules}`); continue; }
        const card = cardToAdd(print, count, rules, pool, everything);
        cards = putCopies(cards, card, to);
        added.push({ name: print.name, count });
      }
      const copies = added.reduce((sum, card) => sum + card.count, 0);
      const lines = [];
      if (added.length > 0) lines.push(`Added: ${added.slice(0, MAX_LINES).map(countAndName).join('; ')}.`);
      if (refused.length > 0) lines.push('Not added:', ...refused.slice(0, MAX_LINES).map((line) => `- ${line}`));
      if (added.length > 0 && to !== 'maybe' && isCommanderStyle(found.deck.format) && !before.some((card) => zoneOf(card) === 'command')) {
        lines.push("This deck has no commander yet, so card colors weren't checked. Help the person pick one first.");
      }
      if (added.length === 0) return { lines };
      return { cards, summary: `Added ${cardsWord(copies)}${to === 'main' ? '' : ` to ${ZONE_WORDS[to]}`}`, lines };
    });
  });

  /* ---------- taking cards out (to the maybe board) and moving them ---------- */

  // Move the asked cards to "to", looking for them in "from" (in that order)
  function moveCards(before, asked, from, to, { rules, pool, format, prints, facts } = {}) {
    let cards = before;
    const moved = [];
    const notMoved = [];
    for (const one of asked) {
      const picked = takeCopies(cards, one.name, one.count, from);
      if (picked.taken.length === 0) {
        const where = copiesIn(cards, one.name, ['command']) > 0 ? 'is in the command zone (use set_deck_commander to change the commander)'
          : copiesIn(cards, one.name, [to]) > 0 ? `is already in ${ZONE_WORDS[to]}`
            : 'is not in the deck';
        notMoved.push(`${one.name}: ${where}`);
        continue;
      }
      const copies = picked.taken.reduce((sum, card) => sum + card.count, 0);
      const name = picked.taken[0].name;
      // Coming off the maybe board into the deck: the deck's rule about which cards may be added counts here too
      if (rules && to !== 'maybe' && picked.taken.some((card) => zoneOf(card) === 'maybe')) {
        const no = poolRefusal(rules, pool, name, copies, copiesIn(picked.cards, name, ['main', 'side', 'command']), false);
        if (no) { notMoved.push(`${name}: ${no}`); continue; }
        const print = prints?.get(one.name);
        const illegal = print ? legalRefusal(print, format, copies, copiesIn(picked.cards, name, ['main', 'side', 'command'])) : null;
        if (illegal) { notMoved.push(`${name}: ${illegal}`); continue; }
        const offRules = print ? ruleRefusal(format, picked.cards, print, copies, facts) : null;
        if (offRules) { notMoved.push(`${name}: ${offRules}`); continue; }
      }
      cards = picked.cards;
      for (const card of picked.taken) cards = putCopies(cards, card, to);
      moved.push({ name, count: copies });
    }
    const lines = [];
    if (moved.length > 0) lines.push(`Moved to ${ZONE_WORDS[to]}: ${moved.slice(0, MAX_LINES).map(countAndName).join('; ')}.`);
    if (notMoved.length > 0) lines.push('Not moved:', ...notMoved.slice(0, MAX_LINES).map((line) => `- ${line}`));
    if (moved.length === 0) return { lines };
    return { cards, summary: `Moved ${cardsWord(moved.reduce((sum, card) => sum + card.count, 0))} to ${ZONE_WORDS[to]}`, lines };
  }

  server.registerTool('remove_deck_cards', {
    title: 'Take cards out of a deck',
    description: "Take cards out of a deck's main deck or sideboard. They are NOT deleted: they move to the deck's maybe board, where the person can still see them and put them back. "
      + 'Leave count out to take every copy.',
    inputSchema: {
      deck: deckAsked,
      cards: z.array(z.object({
        name: z.string().min(1).max(200).describe("The card's name"),
        count: z.number().int().min(1).max(999).optional().describe('How many copies (all of them unless said)'),
      })).min(1).max(MAX_CARDS_PER_CALL).describe('The cards to take out'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, cards: asked }) => {
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    return change(found.deck, (before) => moveCards(before, asked, ['main', 'side'], 'maybe'));
  });

  server.registerTool('move_deck_cards', {
    title: 'Move cards inside a deck',
    description: 'Move cards between a deck\'s main deck, sideboard and maybe board (for example, bring a card back from the maybe board into the main deck). Leave count out to move every copy. '
      + 'Bringing a card off the maybe board follows the deck\'s rule about which cards may be added.',
    inputSchema: {
      deck: deckAsked,
      cards: z.array(z.object({
        name: z.string().min(1).max(200).describe("The card's name"),
        count: z.number().int().min(1).max(999).optional().describe('How many copies (all of them unless said)'),
      })).min(1).max(MAX_CARDS_PER_CALL).describe('The cards to move'),
      to: z.enum(['main', 'side', 'maybe']).describe('Where they go: main, side or maybe'),
      from: z.enum(['main', 'side', 'maybe']).optional().describe('Where they are now (left out: wherever they are)'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, cards: asked, to, from }) => {
    if (from === to) return problem('from and to are the same place.');
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    const mine = await binders();
    // A card going INTO the deck is checked against the banned list
    let prints = null;
    let facts = new Map();
    if (to !== 'maybe') {
      try { prints = await lookUp(asked.map((one) => one.name)); facts = await commanderFacts(found.deck); } catch { return problem("Card names couldn't be looked up just now, so nothing was changed. Please try again in a minute."); }
    }
    // Left to choose, a card going INTO the deck comes off the maybe board first, and one going out leaves the main deck first
    const order = from ? [from] : to === 'main' ? ['maybe', 'side'] : to === 'side' ? ['main', 'maybe'] : ['main', 'side'];
    return change(found.deck, (before, chat) => {
      const rules = readRules(chat.rules);
      const pool = ownedIndex(mine.held, rules.pool === 'binders' ? rules.binders : null);
      return moveCards(before, asked, order, to, { rules, pool, format: found.deck.format, prints, facts });
    });
  });

  /* ---------- the commander ---------- */

  server.registerTool('set_deck_commander', {
    title: "Change a deck's commander",
    description: "Put a card in a deck's command zone (Commander-style formats only). The card may already be in the deck (one copy moves up) or be new. "
      + 'The card that was in that spot is not deleted: it moves to the maybe board, or into the main deck if you say so.',
    inputSchema: {
      deck: deckAsked,
      card: z.string().min(1).max(200).describe("The new commander's full name"),
      spot: z.number().int().min(1).max(2).optional().describe('1 for the commander (the usual), 2 for the partner, Background or signature spell'),
      old_commander_to: z.enum(['maybe', 'main']).optional().describe('Where the card it replaces goes: maybe (the maybe board, the usual) or main (the main deck)'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, card: name, spot = 1, old_commander_to: oldTo = 'maybe' }) => {
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    const { format } = found.deck;
    if (!COMMAND_FORMATS.has(format)) return problem(`"${found.deck.name}" is a ${format} deck, which has no command zone.`);
    if (spot === 2 && format === 'tlr') return problem('Tiny Leaders has only one commander spot.');
    let print;
    try { print = (await lookUp([name])).get(name); } catch { return problem("Card names couldn't be looked up just now, so nothing was changed. Please try again in a minute."); }
    if (!print) return problem(`No card called "${name}" was found (use the full card name). Nothing was changed.`);
    const illegal = legalRefusal(print, format);
    if (illegal) return problem(`${print.name} ${illegal}. Nothing was changed.`);
    const mine = await binders();
    const everything = ownedIndex(mine.held);
    const slot = spot - 1;
    // What the deck's cards are, so the ones that no longer fit the new commander can be pointed out
    let facts = new Map();
    try { facts = await lookup.facts((await getCards('deck', found.deck.id)).map((one) => one.name)); } catch { facts = new Map(); }
    facts.set(plainName(print.name), print);
    // Is this card allowed in that spot? (The app's own rule.) And does a second commander still pair with a new first one?
    let partnerStays = true;
    try {
      const zone = (await getCards('deck', found.deck.id)).map(plainCard).filter((one) => zoneOf(one) === 'command');
      const first = zone.find((one) => (one.slot ?? 0) === 0);
      // (with nothing in spot 1 yet, the second spot has its own message further down)
      if (slot === 0 || first) {
        const query = commanderQuery(format, slot, first);
        if (query && !(await lookup.matches(query, print.name))) {
          return problem(`${print.name} can't go there: ${commanderNeeds(format, slot)}. Nothing was changed.`);
        }
      }
      const second = zone.find((one) => (one.slot ?? 0) === 1);
      if (slot === 0 && second && format !== 'oathbreaker') {
        const query = commanderQuery(format, 1, { extra: { Pairing: JSON.stringify(pairingsOf(print)) } });
        partnerStays = Boolean(query) && await lookup.matches(query, second.name);
      }
    } catch {
      return problem("The commander rules couldn't be checked just now, so nothing was changed. Please try again in a minute.");
    }
    return change(found.deck, (before, chat) => {
      const rules = readRules(chat.rules);
      const pool = rules.pool === 'binders' ? ownedIndex(mine.held, rules.binders) : everything;
      const inSpot = (which) => before.find((card) => zoneOf(card) === 'command' && (card.slot ?? 0) === which);
      if (inSpot(slot) && isNamed(inSpot(slot), print.name)) return { lines: [`${print.name} is already in that spot.`] };
      if (inSpot(1 - slot) && isNamed(inSpot(1 - slot), print.name)) return { problem: `${print.name} is already in the other command zone spot. Nothing was changed.` };
      // A second spot exists only when the commander's own abilities call for one (Oathbreaker always has its signature spell)
      if (slot === 1 && format !== 'oathbreaker') {
        let pairs = [];
        try { pairs = JSON.parse(inSpot(0)?.extra?.Pairing ?? '[]'); } catch { pairs = []; }
        if (!inSpot(0)) return { problem: 'Set the commander (spot 1) first. Nothing was changed.' };
        if (!Array.isArray(pairs) || pairs.length === 0) return { problem: `${inSpot(0).name} has no ability that allows a second commander (no Partner, Background and so on). Nothing was changed.` };
      }
      const lines = [];
      let cards = before;
      // The cards leaving the command zone: the one in this spot, and the partner too when the new commander can't have one
      const leaving = [inSpot(slot)];
      if (slot === 0 && format !== 'oathbreaker' && !partnerStays) leaving.push(inSpot(1));
      for (const old of leaving.filter(Boolean)) {
        cards = putCopies(cards.filter((card) => card !== old), old, oldTo);
        lines.push(`${old.name} moved to ${ZONE_WORDS[oldTo]}.`);
      }
      // The new one: a copy already in the deck moves up, otherwise it is a new card (and the deck's card rule counts)
      const picked = takeCopies(cards, print.name, 1, ['main', 'side', 'maybe']);
      let base = picked.taken[0];
      if (base && zoneOf(base) !== 'maybe') cards = picked.cards;
      else {
        const no = poolRefusal(rules, pool, print.name, 1, copiesIn(cards, print.name, ['main', 'side', 'command']), false);
        if (no) return { problem: `${print.name}: ${no}. Nothing was changed.` };
        if (base) cards = picked.cards;
        else base = cardToAdd(print, 1, rules, pool, everything);
      }
      cards = [...cards, asCommander(base, print, slot)];
      const wrong = deckProblems(format, cards, facts);
      if (wrong.length > 0) lines.push('With this commander, these cards in the deck break a rule (nothing was taken out; ask the person about them):', ...wrong.slice(0, MAX_LINES));
      return { cards, summary: slot === 0 ? `Changed the commander to ${print.name}` : `Put ${print.name} in the second command zone spot`, lines };
    });
  });

  /* ---------- the bracket ---------- */

  server.registerTool('set_deck_bracket', {
    title: "Set a deck's Power bracket",
    description: "Set the Power bracket (1 to 5) the person has chosen for a Commander deck, or clear it (null: not rated). check_deck_bracket shows what the deck's cards say it should be.",
    inputSchema: {
      deck: deckAsked,
      bracket: z.number().int().min(1).max(5).nullable().describe('1 to 5, or null for "not rated"'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, bracket }) => {
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    if (found.deck.format !== 'commander') return problem(`"${found.deck.name}" is a ${found.deck.format} deck. Only Commander decks have brackets.`);
    if ((found.deck.bracket ?? null) === bracket) return text(`Nothing was changed: "${found.deck.name}" is already ${bracket === null ? 'not rated' : `Bracket ${bracket}`}.`);
    return change(found.deck, (before) => ({ cards: before, bracket, summary: bracket === null ? 'Cleared the bracket' : `Set the bracket to ${bracket}` }));
  });

  /* ---------- the deck's rules for chat ---------- */

  server.registerTool('set_deck_rules', {
    title: "Set a deck's rules for chat",
    description: "Save the limits the person asks for on a deck, so they hold in later chats too: which cards may be added (any card, only cards they own, or only cards in binders they name) "
      + 'and a budget in US dollars. Only set or loosen what the person asked for; leave the rest out and it stays as it is. The card rule is enforced when cards are added; the budget is a guide that is reported, not enforced. '
      + 'Basic lands are free (always allowed) unless the person says they must come from their binders too. '
      + 'The answer lists cards already in the deck that break the rule: nothing is taken out, so ask the person what to do. '
      + 'The person can see, change and undo these rules in WUBRG\'r.',
    inputSchema: {
      deck: deckAsked,
      cards_from: z.enum(['any', 'owned', 'binders']).optional().describe('any (any real card), owned (only cards in their binders) or binders (only the binders named in "binders")'),
      binders: z.array(z.string().min(1).max(100)).max(50).optional().describe('The names of the binders cards may come from (sets cards_from to binders)'),
      budget: z.number().positive().max(1000000).nullable().optional().describe('The most the deck should cost, in US dollars; null for no budget'),
      basic_lands_free: z.boolean().optional().describe('true (the usual): basic lands may always be added. false: only when the person says basic lands must come from their binders too'),
    },
    annotations: CHANGES,
  }, async ({ deck: wanted, cards_from: pool, binders: binderNames, budget, basic_lands_free: freeBasics }) => {
    const found = await deckToChange(wanted);
    if (found.problem) return problem(found.problem);
    if ([pool, binderNames, budget, freeBasics].every((one) => one === undefined)) return problem('Say what to change: cards_from, binders, budget or basic_lands_free.');
    const mine = await binders();
    const input = {};
    if (pool !== undefined) input.pool = pool;
    if (binderNames !== undefined) {
      const named = bindersNamed(binderNames, mine.rows);
      if (named.problem) return problem(named.problem);
      input.binders = named.ids;
    }
    if (budget !== undefined) input.budget = budget;
    if (freeBasics !== undefined) input.freeBasics = freeBasics;
    const binderIds = new Set(mine.rows.map((row) => row.id));
    const madeBy = await appName();
    // Read, check and save in ONE step: the switches and the rules are read again at the moment of saving,
    // and the old rules go into the change list, so the person can see what changed and undo it
    let result = null;
    try {
      await saveWithinLimits(owner, async (tx) => {
        const chat = await getDeckChat(owner, found.deck.id, tx);
        if (!(await getAccess(owner, tx)).deckEditing || !chat.editable) throw new SwitchedOff();
        const checked = checkRules(input, chat.rules, binderIds);
        if (checked.error) { result = { problem: checked.error }; return; }
        const summary = ruleChangeWords(chat.rules, checked.value, mine.names, (amount) => money(amount, 'USD'));
        const cards = (await getCards('deck', found.deck.id, tx)).map(plainCard);
        result = { rules: checked.value, summary, cards };
        if (summary === '') return;
        await setDeckChat(owner, found.deck.id, { rules: checked.value }, tx);
        await addChange(owner, found.deck.id, { summary, madeBy, deckName: found.deck.name, before: { rules: chat.rules } }, tx);
      });
    } catch (err) {
      if (err instanceof SwitchedOff) return problem(EDITING_OFF);
      throw err;
    }
    if (result.problem) return problem(result.problem);
    const out = [result.summary === ''
      ? `Nothing was changed: "${found.deck.name}" already has those rules. ${rulesInWords(result.rules, mine.names)}`
      : `Saved the rules for "${found.deck.name}". ${rulesInWords(result.rules, mine.names)} The person can change, clear or undo them in WUBRG'r (open the deck, Chat).`];
    // Cards already in the deck that the rule would not allow: listed, never taken out
    const breakers = ruleBreakers(result.cards, result.rules, ownedIndex(mine.held, result.rules.pool === 'binders' ? result.rules.binders : null));
    if (breakers.length > 0) {
      out.push('Already in the deck but outside this rule (nothing was taken out; ask the person what to do with them):',
        ...breakers.slice(0, MAX_LINES).map((one) => `- ${one.name}: ${one.have === 0 ? 'not there' : `the deck has ${one.need}, only ${one.have} there`}`));
    }
    const budgetNow = await budgetLine(result.cards, result.rules).catch(() => '');
    if (budgetNow) out.push(budgetNow);
    return text(out.join('\n'));
  });

  /* ---------- what the deck is missing (look only) ---------- */

  server.registerTool('deck_missing_cards', {
    title: "The cards a deck needs that I don't own",
    description: "List the cards in a deck that the person does not own enough copies of, counting what is in their binders (any printing counts; the maybe board is not part of the deck). "
      + 'Each card has its price and there is a total to finish the deck, at the person\'s own price choice or at the store asked for. Name binders to count only those.',
    inputSchema: {
      deck: deckAsked,
      binders: z.array(z.string().min(1).max(100)).max(50).optional().describe('Count only these binders (by name). Left out: every binder.'),
      ...PRICE_ASK,
    },
    annotations: LOOKS,
  }, async ({ deck: wanted, binders: binderNames, store, price: priceName }) => {
    const found = await findDeck(owner, wanted);
    if (found.problem) return problem(found.problem);
    const mine = await binders();
    let only = null;
    if (binderNames !== undefined && binderNames.length > 0) {
      const named = bindersNamed(binderNames, mine.rows);
      if (named.problem) return problem(named.problem);
      only = named.ids;
    }
    const cards = (await getCards('deck', found.deck.id)).map(plainCard);
    const where = only ? (only.length === 1 ? `the binder "${mine.names.get(only[0])}"` : `${only.length} binders`) : 'your binders';
    if (cards.every((card) => zoneOf(card) === 'maybe')) return text(`"${found.deck.name}" has no cards in it yet.`);
    const { missing, otherPrinting } = missingCards(cards, ownedIndex(mine.held, only));
    const out = [];
    if (missing.length === 0) {
      out.push(`${found.deck.name}: every card is in ${where}.`);
    } else {
      const priced = await pricer(missing.map((one) => one.card), { store, price: priceName });
      if (priced.problem) return problem(priced.problem);
      const { price, each } = priced;
      let total = 0;
      let unpriced = 0;
      let standIns = 0;
      const lines = missing.map((one) => {
        const cost = each(one.card);
        if (cost === null) unpriced += one.short; else total += cost * one.short;
        if (cost !== null && each.standIn(one.card)) standIns += one.short;
        const have = one.have > 0 ? ` (have ${one.have} of ${one.need})` : '';
        return `- ${one.short}x ${one.name}${have}: ${cost === null ? 'no price' : `${money(cost, price.currency)}${one.short > 1 ? ' each' : ''}`}`;
      });
      const short = missing.reduce((sum, one) => sum + one.short, 0);
      const made = await prices.built();
      out.push(`${found.deck.name}: ${cardsWord(short)} not in ${where} (${missing.length} different).`, ...lines.slice(0, MAX_LINES));
      if (lines.length > MAX_LINES) out.push(`(Showing the first ${MAX_LINES} of ${lines.length}.)`);
      out.push('', `To finish the deck: ${money(Math.round(total * 100) / 100, price.currency)} (${price.label} prices${made ? ` from ${new Date(made).toISOString().slice(0, 10)}` : ''}, for the printing the deck lists).`);
      if (standIns > 0) out.push(standInNote(standIns, price));
      if (unpriced > 0) out.push(`${cardsWord(unpriced)} with no price ${unpriced === 1 ? 'is' : 'are'} not in that total.`);
    }
    if (otherPrinting.length > 0) out.push('', `Owned, but as a different printing from the one in the deck: ${otherPrinting.slice(0, MAX_LINES).join('; ')}.`);
    return text(out.join('\n'));
  });
}
