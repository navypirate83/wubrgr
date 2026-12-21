/* =====================================================================
   THE CHAT EDITING SWITCHES (/chat-access/...)
   A chat assistant can only LOOK at an account unless the person switches
   deck editing on. These routes are how the APP (never a chat assistant)
   reads and flips those switches, sets a deck's rules for chat, and undoes
   a change a chat assistant made.
   Mounted behind requireAuth in app.js, which takes only the app's own
   login token: a chat assistant's token is refused here, so no chat
   assistant can switch anything on for itself. Every search is filtered by
   the owner, so nobody can read or change anyone else's.
   - GET  /chat-access                  the two account switches, and every deck with its
                                        switch, rules and latest chat changes
   - PUT  /chat-access                  flip "deckEditing" and/or "newDecks"
   - PUT  /chat-access/decks/:id        flip one deck's switch ("editable") and/or set its "rules"
   - POST /chat-access/decks/:id/undo   put the deck back to how it was before a change
                                        ({ change: its id }); that change and any later ones are forgotten.
                                        Only what those changes touched goes back: the cards, the rules, or both
   ===================================================================== */

import { Router } from 'express';
import {
  deleteCards, getContainer, insertCards, listContainers, setDeckBracket,
} from '../db/collections.js';
import {
  deleteChangesFrom, getAccess, getChange, getDeckChat, listChanges, listChangesFrom, listDeckChat, setAccess, setDeckChat,
} from '../db/chatAccess.js';
import { handleDbError } from '../middleware/errorHandler.js';
import { saveWithinLimits } from '../utils/accountLimits.js';
import { recordAudit } from '../db/chatAudit.js';
import { cardFromCopy, checkRules, readRules } from '../utils/chatDeckEdit.js';

const router = Router();

const notFound = (res) => res.status(404).json({ error: 'Not found' });
// Answers here are about one person's switches: never kept by a browser or anything in between
const noStore = (res) => res.set('Cache-Control', 'no-store');

// One deck's chat state as the app receives it
function deckJson(deck, chat, changes) {
  return {
    id: deck.id, name: deck.name, editable: chat?.editable ?? false, madeByChat: chat?.madeByChat ?? false,
    rules: readRules(chat?.rules), changes: changes ?? [],
  };
}

router.get('/', async (req, res) => {
  noStore(res);
  try {
    const owner = req.user.sub;
    const [access, { rows }, chat, changes] = await Promise.all([
      getAccess(owner), listContainers('deck', owner, { skip: 0, limit: 500 }), listDeckChat(owner), listChanges(owner),
    ]);
    return res.json({ ...access, decks: rows.map((deck) => deckJson(deck, chat.get(deck.id), changes.get(deck.id))) });
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.put('/', async (req, res) => {
  noStore(res);
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const changes = {};
  for (const name of ['deckEditing', 'newDecks']) {
    if (body[name] === undefined) continue;
    if (typeof body[name] !== 'boolean') return res.status(400).json({ error: `${name} must be true or false` });
    changes[name] = body[name];
  }
  if (Object.keys(changes).length === 0) return res.status(400).json({ error: 'Send deckEditing and/or newDecks' });
  try {
    return res.json(await setAccess(req.user.sub, changes));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.put('/decks/:id', async (req, res) => {
  noStore(res);
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  if (body.editable !== undefined && typeof body.editable !== 'boolean') return res.status(400).json({ error: 'editable must be true or false' });
  if (body.editable === undefined && body.rules === undefined) return res.status(400).json({ error: 'Send editable and/or rules' });
  try {
    const owner = req.user.sub;
    const deck = await getContainer('deck', owner, req.params.id);
    if (!deck) return notFound(res);
    const changes = {};
    if (body.editable !== undefined) changes.editable = body.editable;
    if (body.rules !== undefined) {
      const { rows } = await listContainers('binder', owner, { skip: 0, limit: 500 });
      const checked = checkRules(body.rules, (await getDeckChat(owner, deck.id)).rules, new Set(rows.map((row) => row.id)));
      if (checked.error) return res.status(400).json({ error: checked.error });
      changes.rules = checked.value;
    }
    const chat = await setDeckChat(owner, deck.id, changes);
    return res.json(deckJson(deck, chat, (await listChanges(owner, [deck.id])).get(deck.id)));
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Put a deck back to how it was just before one of a chat assistant's changes. Later changes are undone with
// it. If any of them changed the deck, its cards and bracket go back (and anything the person changed in them
// since goes too, which is why the app asks first). If any changed the rules, the rules go back. All or nothing.
router.post('/decks/:id/undo', async (req, res) => {
  noStore(res);
  try {
    const owner = req.user.sub;
    const deck = await getContainer('deck', owner, req.params.id);
    if (!deck) return notFound(res);
    const change = await getChange(owner, deck.id, req.body?.change);
    if (!change) return notFound(res);
    const undone = await listChangesFrom(owner, deck.id, change.createdAt);
    // The oldest "before" of each kind is how things were just before the change that was picked
    const deckBefore = undone.find((one) => Array.isArray(one.before?.cards))?.before;
    const rulesBefore = undone.find((one) => one.before?.rules !== undefined)?.before;
    const over = await saveWithinLimits(owner, async (tx) => {
      if (deckBefore) {
        const cards = deckBefore.cards.map(cardFromCopy);
        await deleteCards('deck', deck.id, tx);
        await insertCards('deck', owner, deck.id, cards.map((card, position) => ({ ...card, position })), tx);
        // (this also notes the time on the deck, so the person's devices bring the old cards back down)
        await setDeckBracket(deck.id, deckBefore.bracket ?? null, tx);
      }
      if (rulesBefore) await setDeckChat(owner, deck.id, { rules: rulesBefore.rules }, tx);
      await deleteChangesFrom(deck.id, change.createdAt, tx);
      // The activity log keeps a line for the undo too (in this same step), and never forgets the change it undid
      await recordAudit(owner, {
        ability: 'undo', madeBy: 'you, in the app', deckName: deck.name, result: 'undone',
        what: `Put the deck back to how it was before: ${change.summary}`,
      }, tx);
    });
    if (over) return res.status(400).json({ error: over });
    return res.json(deckJson(deck, await getDeckChat(owner, deck.id), (await listChanges(owner, [deck.id])).get(deck.id)));
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
