/* =====================================================================
   ADMIN ROUTES (/admin/...)
   Only for the admin account (mounted behind requireAuth AND
   requireAdmin in app.js). Admin power is kept to managing accounts: an
   admin can NOT read other people's binders or lists (a privacy choice).
   - GET    /admin/storage      how full the database is (megabytes used, and of how many)
   - GET    /admin/health?range=24h   how the server is doing (1h, 24h, 7d or 30d): requests, errors, speed,
                                the slowest routes and the latest failed requests (counts only)
   - GET    /admin/services     are the outside things the app leans on answering? (database, Scryfall search and
                                pictures, file storage): ok / slow / down for each. Kept for one minute.
   - GET    /admin/help-search  the Help search's chunk count, and when it was last checked
   - POST   /admin/help-search/update   bring the Help search up to date now, without waiting for midnight UTC
   - GET    /admin/chat-activity?limit=100&offset=0   the signed-in admin's OWN chat door activity lines (what chat
                                assistants looked at, changed or were refused on their decks), newest first, with
                                "more": true when there are older lines. Never anyone else's lines.
   - GET    /admin/gatekeeper   the photo Gatekeeper's newest run results (see db/gatekeeper.js)
   - GET    /admin/users        everyone's account details (never passwords), a page at a time,
                                including when each account was last used (lastAccessAt)
   - GET    /admin/users/:id/usage   how much room one person's cards take: { bytes, bytesLimit, cards }
                                (numbers only; the cards themselves stay private)
   - PATCH  /admin/users/:id    change one person's rights: { roles: [...] }, a list holding any of
                                "prism", "aiscan" and "admin" (an empty list = a normal account)
   - DELETE /admin/users/:id    delete a person and everything they own: { name } must be
                                their name (or username, or email) typed out, as a last check
   Two rules protect the admins: nobody can change or delete their OWN account here (so an
   admin can't lock themselves out), and the LAST admin can't be taken down or deleted
   (checked before the change and again after it, so two admins acting on each other at the
   same moment can never leave zero admins).
   A change of rights counts on the person's very next request (the server reads the rights from the
   account each time: see middleware/auth.js). What the person's APP shows catches up when it next renews
   its login, within 15 minutes, or when they sign in again.
   ===================================================================== */

import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { listAudit } from '../db/chatAudit.js';
import { gatekeeperSummary } from '../db/gatekeeper.js';
import { countPeople, countWithRole, findUserById, listPeople, removeRole, setRoles } from '../db/accounts.js';
import { deleteAccountAndData } from '../utils/deleteAccount.js';
import { handleDbError } from '../middleware/errorHandler.js';
import { accountUsage, limits } from '../utils/accountLimits.js';
import { helpIndexStatus, syncHelp } from '../utils/helpIndex.js';
import { log } from '../utils/log.js';
import { parsePaging } from '../utils/paging.js';
import { cleanRoles } from '../utils/roles.js';
import { RANGES, flush, report } from '../utils/requestStats.js';
import { serviceReport } from '../utils/serviceChecks.js';

const router = Router();

// What the photo Gatekeeper on the owner's computer found: the newest run, and how many photos wait for approval
router.get('/gatekeeper', async (req, res) => {
  try {
    return res.json(await gatekeeperSummary());
  } catch (err) {
    return handleDbError(err, res);
  }
});

// How full the database is. The free database holds about 512 MB (DB_LIMIT_MB says otherwise if that ever changes),
// shared by everything kept in it, so an admin can see it filling up long before saving starts to fail.
router.get('/storage', async (req, res) => {
  try {
    // The size of the whole database, as Postgres itself reports it (data and indexes together)
    const size = await db().execute(sql`select pg_database_size(current_database())::bigint as bytes`);
    const limitMb = Number(process.env.DB_LIMIT_MB) > 0 ? Number(process.env.DB_LIMIT_MB) : 512;
    const usedMb = Math.round(Number(size.rows[0].bytes) / (1024 * 1024));
    return res.json({ usedMb, limitMb, percent: Math.round((usedMb / limitMb) * 100) });
  } catch (err) {
    return handleDbError(err, res);
  }
});

// How the server is doing: requests, failures and speed over a range ("1h", "24h", "7d" or "30d"), the slowest
// routes and the latest failed requests. Counts only (see utils/requestStats.js); nothing about who asked.
router.get('/health', async (req, res) => {
  const range = req.query.range ?? '24h';
  if (typeof range !== 'string' || !Object.hasOwn(RANGES, range)) {
    return res.status(400).json({ error: 'range must be 1h, 24h, 7d or 30d' });
  }
  try {
    // Save what is waiting in memory first, so the page is up to date
    await flush();
    return res.json(await report(range));
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Are the outside things the app leans on answering? Each one gets a tiny read-only question with a time limit
// (see utils/serviceChecks.js). The answer is reused for a minute so refreshing can't hammer anything.
router.get('/services', async (req, res) => {
  try {
    return res.json(await serviceReport());
  } catch (err) {
    return handleDbError(err, res);
  }
});

// The Help search: how many chunks the database holds, and when it was last checked against the Help
router.get('/help-search', async (req, res) => {
  try {
    return res.json(await helpIndexStatus());
  } catch (err) {
    return handleDbError(err, res);
  }
});

// "Update search now": the same check that runs by itself at midnight UTC
router.post('/help-search/update', async (req, res) => {
  try {
    const result = await syncHelp();
    return res.json({ ...result, ...(await helpIndexStatus()) });
  } catch (err) {
    log.warn('help_index_failed', { message: err.message });
    return res.status(503).json({ error: "The search couldn't be updated just now. Nothing was changed." });
  }
});

// The chat door's activity log for the admin's OWN account only (an admin can't read anyone else's lines, the same
// privacy choice as the binders). Newest first, a page at a time: "limit" (1 to 100, default 100) and "offset" (how
// many newer lines to skip). It asks for one extra line to know whether there are older ones ("more").
router.get('/chat-activity', async (req, res) => {
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ error: 'limit must be a whole number from 1 to 100' });
  if (!Number.isInteger(offset) || offset < 0) return res.status(400).json({ error: 'offset must be a whole number, 0 or more' });
  try {
    const rows = await listAudit(String(req.user.sub), limit + 1, offset);
    const lines = rows.slice(0, limit).map((row) => ({
      id: row.id,
      at: row.createdAt,
      madeBy: row.madeBy,
      ability: row.ability,
      deckName: row.deckName,
      what: row.what,
      result: row.result,
    }));
    return res.json({ lines, more: rows.length > limit });
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.get('/users', async (req, res) => {
  const paging = parsePaging(req.query);
  if (paging.error) return res.status(400).json({ error: paging.error });
  try {
    const [users, total] = await Promise.all([
      // Only the fields that are safe to show (never the password)
      listPeople({ skip: paging.skip, limit: paging.limit }),
      countPeople(),
    ]);
    res.set('X-Total-Count', String(total));
    return res.json(users);
  } catch (err) {
    return handleDbError(err, res);
  }
});

// The person in the address, or null (no such account, or not even an id)
async function findPerson(id) {
  return findUserById(id);
}

// Is this the only admin left?
async function isLastAdmin(person) {
  return person.roles.includes('admin') && (await countWithRole('admin')) <= 1;
}

// THE CHECK AFTER THE CHANGE. Counting the admins first and changing afterwards are two separate steps, so two
// admins taking each other down at the very same moment could both count "2, fine" and both go through, leaving
// nobody who can open the Admin page. So after an admin right has been taken away, the admins are counted AGAIN.
// If none is left, the person is given back the rights they had, and the caller answers "the last admin can't...".
// (If two do this at once, both are undone, or one goes through and the other is undone: never zero admins.)
// Gives true when the change had to be undone.
async function undoIfNoAdminLeft(person) {
  if ((await countWithRole('admin')) > 0) return false;
  await setRoles(person._id, [...person.roles]);
  return true;
}

// How much room one person's cards take (just two numbers and the limit, so the admin can see who is
// getting full: the cards themselves stay private). It uses the same measuring as the limit that saves
// are held to, and as the bar at the top of the person's own Settings, so all three always agree.
router.get('/users/:id/usage', async (req, res) => {
  try {
    const person = await findPerson(req.params.id);
    if (!person) return res.status(404).json({ error: 'No such person' });
    const usage = await accountUsage(String(person._id));
    return res.json({ bytes: usage.bytes, bytesLimit: limits().bytes, cards: usage.cards });
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.patch('/users/:id', async (req, res) => {
  try {
    // The new list of rights: must be a list of known names (repeats are dropped)
    const checked = cleanRoles(req.body?.roles);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const { roles } = checked;
    const person = await findPerson(req.params.id);
    if (!person) return res.status(404).json({ error: 'No such person' });
    if (String(person._id) === req.user.sub) return res.status(403).json({ error: 'You can\'t change your own rights' });
    if (!roles.includes('admin') && await isLastAdmin(person)) return res.status(409).json({ error: 'The last admin can\'t be taken down' });
    // Only the rights change, nothing else
    await setRoles(person._id, roles);
    // An admin right was just taken away: make sure an admin is still left (see undoIfNoAdminLeft)
    if (person.roles.includes('admin') && !roles.includes('admin') && await undoIfNoAdminLeft(person)) {
      return res.status(409).json({ error: 'The last admin can\'t be taken down' });
    }
    return res.json({ id: String(person._id), roles });
  } catch (err) {
    return handleDbError(err, res);
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const person = await findPerson(req.params.id);
    if (!person) return res.status(404).json({ error: 'No such person' });
    if (String(person._id) === req.user.sub) return res.status(403).json({ error: 'You can\'t delete your own account here' });
    if (await isLastAdmin(person)) return res.status(409).json({ error: 'The last admin can\'t be deleted' });
    // The name must be typed out, as the page asks (capitals and spaces at the ends don't matter)
    const typed = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase() : '';
    const wanted = [person.name, person.username, person.email].filter(Boolean).map((text) => text.trim().toLowerCase());
    if (typed === '' || !wanted.includes(typed)) return res.status(400).json({ error: 'Type the person\'s name to confirm' });
    // Deleting an admin: first take away just the admin right and make sure an admin is still left (see
    // undoIfNoAdminLeft). Only then is the account and everything in it deleted, which can't be undone.
    if (person.roles.includes('admin')) {
      await removeRole(person._id, 'admin');
      if (await undoIfNoAdminLeft(person)) return res.status(409).json({ error: 'The last admin can\'t be deleted' });
    }
    await deleteAccountAndData(person._id);
    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res);
  }
});

export default router;
