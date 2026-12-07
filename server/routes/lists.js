/* =====================================================================
   CARD LIST ROUTES (/lists/...)
   Lists work like binders, but they are an ordered line of cards with
   no pages or pockets. Mounted behind requireAuth in app.js; every
   search is filtered by the owner (see ownerFilter).
   - GET    /lists              my lists (with how many cards each)
   - POST   /lists              make a list (name, and optionally its look)
   - GET    /lists/:id          one list
   - PUT    /lists/:id          rename it or change its look
   - DELETE /lists/:id          delete it and its cards
   - GET    /lists/:id/cards    its cards, in order
   - PUT    /lists/:id/cards    replace all its cards (the order sent is kept)
   ===================================================================== */

import { Router } from 'express';
import {
  cardJson, containerJson, createContainer, deleteCards, deleteContainer, getCards, getContainer, insertCards, listContainers, touchContainer, updateContainer,
} from '../db/collections.js';
import { handleDbError } from '../middleware/errorHandler.js';
import { parsePaging } from '../utils/paging.js';
import { validateList, validateListCard } from '../utils/validate.js';
import { roomForCards, roomForOneMore, saveWithinLimits } from '../utils/accountLimits.js';

const router = Router();

// The most cards one list may hold (a safety cap)
const MAX_CARDS_PER_LIST = 10000;
const notFound = (res) => res.status(404).json({ error: 'Not found' });

router.get('/', async (req, res) => {
  const paging = parsePaging(req.query);
  if (paging.error) return res.status(400).json({ error: paging.error });
  try {
    const { rows, total, counts } = await listContainers('list', req.user.sub, paging);
    res.set('X-Total-Count', String(total));
    return res.json(rows.map((row) => ({ ...containerJson('list', row), cardCount: counts.get(row.id) ?? 0 })));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.post('/', async (req, res) => {
  const result = validateList(req.body);
  if (result.error) return res.status(400).json({ error: result.error });
  try {
    // Not past the most lists one account may have (see utils/accountLimits.js)
    const full = await roomForOneMore('list', req.user.sub, 'lists', 'lists');
    if (full) return res.status(400).json({ error: full });
    const made = await createContainer('list', req.user.sub, result.value);
    return res.status(201).json(containerJson('list', made));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const found = await getContainer('list', req.user.sub, req.params.id);
    if (!found) return notFound(res);
    return res.json(containerJson('list', found));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.put('/:id', async (req, res) => {
  const result = validateList(req.body);
  if (result.error) return res.status(400).json({ error: result.error });
  try {
    const changed = await updateContainer('list', req.user.sub, req.params.id, result.value);
    if (!changed) return notFound(res);
    return res.json(containerJson('list', changed));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    // The cards go with it (the database removes them in the same step)
    if (!(await deleteContainer('list', req.user.sub, req.params.id))) return notFound(res);
    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.get('/:id/cards', async (req, res) => {
  try {
    const found = await getContainer('list', req.user.sub, req.params.id);
    if (!found) return notFound(res);
    // In the order they were saved (the "position" each card remembers)
    const cards = await getCards('list', found.id);
    res.set('X-Total-Count', String(cards.length));
    return res.json(cards.map((card) => cardJson('list', card)));
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Replaces all the list's cards. The order sent is the order kept: the
// server numbers the cards 0, 1, 2... Everything is checked first, then
// swapped in one all-or-nothing transaction.
router.put('/:id/cards', async (req, res) => {
  const cards = req.body?.cards;
  if (!Array.isArray(cards)) return res.status(400).json({ error: 'cards must be a list' });
  if (cards.length > MAX_CARDS_PER_LIST) return res.status(400).json({ error: `A list can hold at most ${MAX_CARDS_PER_LIST} cards` });

  const checked = [];
  for (let index = 0; index < cards.length; index += 1) {
    const result = validateListCard(cards[index]);
    if (result.error) return res.status(400).json({ error: `Card ${index}: ${result.error}` });
    checked.push({ ...result.value, position: index });
  }

  try {
    const found = await getContainer('list', req.user.sub, req.params.id);
    if (!found) return notFound(res);
    // Not past the most cards one account may keep (this list's present cards are about to be replaced)
    const full = await roomForCards(req.user.sub, checked.length, { kind: 'list', id: found.id });
    if (full) return res.status(400).json({ error: full });
    // The swap, all or nothing. The account is measured again once the cards are written, and the whole
    // swap is undone if that puts it over a limit (see saveWithinLimits).
    const over = await saveWithinLimits(req.user.sub, async (tx) => {
      await deleteCards('list', found.id, tx);
      await insertCards('list', req.user.sub, found.id, checked, tx);
      // Note the time on the list itself, so other devices can tell its cards changed
      await touchContainer('list', found.id, tx);
    });
    if (over) return res.status(400).json({ error: over });
    return res.json({ saved: checked.length });
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
