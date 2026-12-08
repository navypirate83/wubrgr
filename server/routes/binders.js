/* =====================================================================
   BINDER AND CARD ROUTES (/binders/...)
   Mounted behind requireAuth in app.js, so every request here has a
   signed-in person in req.user. THE KEY RULE: every search is filtered
   by the owner (ownerFilter), and the owner is never taken from the
   request. Asking for someone else's binder gets "Not found", exactly
   like an id that doesn't exist.
   - GET    /binders               my binders (with how many cards each)
   - POST   /binders               make a binder
   - GET    /binders/:id           one binder
   - PUT    /binders/:id           change a binder's details
   - DELETE /binders/:id           delete a binder and its cards
   - GET    /binders/:id/cards     all its cards
   - PUT    /binders/:id/cards     replace all its cards in one go
   - POST   /binders/import        make a binder from the text of a .csv file
   - GET    /binders/:id/export    the binder as a .csv file
   A binder has no size limit of its own: only the account's limits apply
   (utils/accountLimits.js). Each card still carries "page" and "pocket"
   numbers, which keep the cards in order (older installed apps expect them).
   ===================================================================== */

import { Router } from 'express';
import {
  cardJson, containerJson, createContainer, deleteContainer, getCards, getContainer, insertCards, deleteCards, listContainers, touchContainer, updateContainer,
} from '../db/collections.js';
import { COVER_SYMBOL_PATTERN } from '../utils/collectionRules.js';
import { handleDbError } from '../middleware/errorHandler.js';
import { log } from '../utils/log.js';
import { parsePaging } from '../utils/paging.js';
import { validateBinder, validateCard, checkDate } from '../utils/validate.js';
import { binderToCsv, readCsvRows, KEPT_COLUMNS } from '../utils/binderCsv.js';
import { limits, roomForCards, roomForOneMore, saveWithinLimits } from '../utils/accountLimits.js';

const router = Router();

// How many cards to write to the database in one go is set in db/collections.js (the free database
// handles about 100 operations a second, so we write in batches, never one card per request)

// The same 404 for "doesn't exist" and "isn't yours"
const notFound = (res) => res.status(404).json({ error: 'Not found' });

/* ---------- the list of my binders ---------- */

router.get('/', async (req, res) => {
  const paging = parsePaging(req.query);
  if (paging.error) return res.status(400).json({ error: paging.error });
  try {
    const { rows, total, counts } = await listContainers('binder', req.user.sub, paging);
    res.set('X-Total-Count', String(total));
    return res.json(rows.map((b) => ({ ...containerJson('binder', b), cardCount: counts.get(b.id) ?? 0 })));
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- make a binder from a .csv file ---------- */
// (before the "/:id" routes, or "import" would be taken for an id)

router.post('/import', async (req, res) => {
  const text = req.body?.csv;
  if (typeof text !== 'string' || text.trim() === '') return res.status(400).json({ error: 'csv must be the text of a .csv file' });

  let rows;
  try {
    rows = readCsvRows(text);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  if (rows.length === 0) return res.status(400).json({ error: 'The file has no cards' });
  // A file with more rows than a whole account may hold is turned away before any work is done on it
  if (rows.length > limits().cards) return res.status(400).json({ error: `A file can have at most ${limits().cards} rows` });

  // The binder's own details come from the first row (or from the request)
  const first = rows[0];
  const layoutText = /^[0-9]{1,2}x[0-9]{1,2}$/.test(first['Page layout'] ?? '') ? first['Page layout'] : '4x4';
  const [across, down] = layoutText.split('x').map(Number);
  const perPage = Math.max(1, across * down);

  const taken = new Set();
  const valid = [];
  const skipped = [];
  let autoPage = 1;
  let autoPocket = 1;

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // row 1 is the column names
    const skip = (reason) => skipped.push({ row: rowNumber, reason });

    // Only rows with a real Scryfall ID are accepted here: the picture
    // address is built from it (the app's own importer can look up the rest)
    const id = (row['Scryfall ID'] ?? '').toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return skip('Missing or invalid Scryfall ID');
    const face = (row.Side ?? '').toLowerCase() === 'back' ? 1 : 0;

    // Quantity: a whole number from 1 to 999 (blank means 1)
    const quantityText = row.Quantity === undefined || row.Quantity === '' ? '1' : row.Quantity;
    if (!/^[0-9]{1,4}$/.test(quantityText) || Number(quantityText) < 1 || Number(quantityText) > 999) {
      return skip(`Quantity ${quantityText} is not a whole number from 1 to 999`);
    }

    // The card's place in the order: from the Page and Pocket columns, or the next free one
    let page = Number(row.Page);
    let pocket = Number(row.Pocket);
    if (!Number.isInteger(page) || !Number.isInteger(pocket) || page < 1 || pocket < 1) {
      while (taken.has(`${autoPage}-${autoPocket}`)) {
        autoPocket += 1;
        if (autoPocket > perPage) { autoPage += 1; autoPocket = 1; }
      }
      page = autoPage;
      pocket = autoPocket;
    }
    if (taken.has(`${page}-${pocket}`)) return skip(`Page ${page}, pocket ${pocket} already has a card`);

    const card = {
      page,
      pocket,
      name: row.Name,
      set: row['Set code'] ?? '',
      number: row['Collector number'] ?? '',
      face,
      image: `https://cards.scryfall.io/normal/${face ? 'back' : 'front'}/${id[0]}/${id[1]}/${id}.jpg`,
      lang: row.Language || 'en',
      count: Number(quantityText),
      foil: ['foil', 'etched', 'true', 'yes'].includes((row.Foil ?? '').toLowerCase()),
    };
    if (row.Added) {
      const dateProblem = checkDate(row.Added, 'Added');
      if (dateProblem) return skip(dateProblem);
      card.added = row.Added;
    }
    // The columns we only keep (condition, rarity, ...)
    const extra = {};
    for (const [column, usual] of Object.entries(KEPT_COLUMNS)) {
      const value = row[column] || usual;
      if (value !== '') extra[column] = value;   // (no empty notes)
    }
    if ((row.Foil ?? '').toLowerCase() === 'etched') extra.Foil = 'etched';
    card.extra = extra;

    const result = validateCard(card, { withPlace: true });
    if (result.error) return skip(result.error);
    taken.add(`${page}-${pocket}`);
    valid.push(result.value);
  });

  // The binder: name from the request or the file, kept to 40 characters
  const wantedName = typeof req.body.name === 'string' ? req.body.name : first.Binder || 'Imported';
  const biggestPage = valid.reduce((most, card) => Math.max(most, card.page), 1);
  const details = validateBinder({
    name: wantedName.trim().slice(0, 40) || 'Imported',
    color: COVER_SYMBOL_PATTERN.test(first['Cover symbol'] ?? '') ? first['Cover symbol'] : null,
    cover: first['Cover color'] || 'black',
    pages: Math.max(biggestPage, Number(first.Pages) || 10),
    pageLayout: layoutText,
  });
  if (details.error) return res.status(400).json({ error: details.error });

  try {
    // Not past what one account may keep (see utils/accountLimits.js): one more binder, and these cards
    const full = (await roomForOneMore('binder', req.user.sub, 'binders', 'binders')) ?? (await roomForCards(req.user.sub, valid.length));
    if (full) return res.status(400).json({ error: full });
    // The binder and its cards go in as ONE all-or-nothing step, and the account is measured again once they
    // are in (their real size is only known now): if it is over a limit, everything is undone and the upload
    // is refused. Nothing half-made is ever left behind.
    let made;
    const over = await saveWithinLimits(req.user.sub, async (tx) => {
      made = await createContainer('binder', req.user.sub, details.value, tx);
      await insertCards('binder', req.user.sub, made.id, valid, tx);
    });
    if (over) return res.status(400).json({ error: over });
    return res.status(201).json({ binder: { id: made.id, name: made.name }, imported: valid.length, skipped });
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- make a binder ---------- */

router.post('/', async (req, res) => {
  const result = validateBinder(req.body);
  if (result.error) return res.status(400).json({ error: result.error });
  // A stopwatch for this one job, and a line saying who started it (their id, never their email or name).
  // The body (the binder's name and so on) is never written to the log.
  const started = Date.now();
  log.info('binder_create_start', { userId: req.user.sub });
  try {
    // Not past the most binders one account may have (see utils/accountLimits.js)
    const full = await roomForOneMore('binder', req.user.sub, 'binders', 'binders');
    if (full) {
      // Turned away because the account is full: say so, so a "start" with no "ok" has a reason
      log.info('binder_create_refused', { userId: req.user.sub, reason: 'account_full' });
      return res.status(400).json({ error: full });
    }
    // The owner is always the signed-in person; one in the body is ignored
    const binder = await createContainer('binder', req.user.sub, result.value);
    // The job worked: say so, and how long it took
    log.info('binder_create_ok', { userId: req.user.sub, ms: Date.now() - started });
    return res.status(201).json(containerJson('binder', binder));
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- one binder ---------- */

router.get('/:id', async (req, res) => {
  try {
    const binder = await getContainer('binder', req.user.sub, req.params.id);
    if (!binder) return notFound(res);
    return res.json(containerJson('binder', binder));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.put('/:id', async (req, res) => {
  // On an update, fields not sent are skipped, but any sent must pass
  const result = validateBinder(req.body, { partial: true });
  if (result.error) return res.status(400).json({ error: result.error });
  try {
    const binder = await updateContainer('binder', req.user.sub, req.params.id, result.value);
    if (!binder) return notFound(res);
    return res.json(containerJson('binder', binder));
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    // The binder's cards go with it (the database removes them in the same step)
    if (!(await deleteContainer('binder', req.user.sub, req.params.id))) return notFound(res);
    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- a binder's cards ---------- */

router.get('/:id/cards', async (req, res) => {
  try {
    const binder = await getContainer('binder', req.user.sub, req.params.id);
    if (!binder) return notFound(res);
    const cards = await getCards('binder', binder.id);
    res.set('X-Total-Count', String(cards.length));
    return res.json(cards.map((card) => cardJson('binder', card)));
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Replaces ALL the binder's cards in one go (the app saves a whole
// binder at a time). Every card is checked first; if any is bad nothing
// is written. The swap happens inside a "transaction" (all or nothing),
// so a failure can't leave half a binder.
router.put('/:id/cards', async (req, res) => {
  const cards = req.body?.cards;
  if (!Array.isArray(cards)) return res.status(400).json({ error: 'cards must be a list' });
  // Only the account's card limit applies (checked again, across everything, further down)
  if (cards.length > limits().cards) return res.status(400).json({ error: `An account can hold at most ${limits().cards} cards` });

  const checked = [];
  const taken = new Set();
  for (let index = 0; index < cards.length; index += 1) {
    const result = validateCard(cards[index], { withPlace: true });
    if (result.error) return res.status(400).json({ error: `Card ${index}: ${result.error}` });
    const place = `${result.value.page}-${result.value.pocket}`;
    if (taken.has(place)) return res.status(400).json({ error: `Card ${index}: page ${result.value.page}, pocket ${result.value.pocket} is already used by another card` });
    taken.add(place);
    checked.push(result.value);
  }

  try {
    const binder = await getContainer('binder', req.user.sub, req.params.id);
    if (!binder) return notFound(res);
    // Not past the most cards one account may keep (this binder's present cards are about to be replaced,
    // so they are not counted twice)
    const full = await roomForCards(req.user.sub, checked.length, { kind: 'binder', id: binder.id });
    if (full) return res.status(400).json({ error: full });

    // The swap, all or nothing. The account is measured again once the cards are written, and the whole
    // swap is undone if that puts it over a limit (see saveWithinLimits).
    const over = await saveWithinLimits(req.user.sub, async (tx) => {
      await deleteCards('binder', binder.id, tx);
      await insertCards('binder', req.user.sub, binder.id, checked, tx);
      // Note the time on the binder itself, so other devices can tell its cards changed
      await touchContainer('binder', binder.id, tx);
    });
    if (over) return res.status(400).json({ error: over });
    return res.json({ saved: checked.length });
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- export ---------- */

router.get('/:id/export', async (req, res) => {
  try {
    const binder = await getContainer('binder', req.user.sub, req.params.id);
    if (!binder) return notFound(res);
    const cards = await getCards('binder', binder.id);
    // A file name with only safe characters
    const fileName = binder.name.replace(/[^A-Za-z0-9 _-]/g, '_') || 'binder';
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${fileName}.csv"`);
    return res.send(binderToCsv(binder, cards));
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
