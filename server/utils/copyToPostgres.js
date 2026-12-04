/* =====================================================================
   COPYING THE DATA FROM MONGODB INTO POSTGRES
   This is the one-time move of everybody's accounts, binders, cards, lists,
   decks, PRISM sets, settings and logins. It only READS MongoDB (it never
   changes or deletes anything there), and writes into Postgres.
   What it does, in order:
     1. (Unless it is a practice "dry run") checks the Postgres tables are
        empty, or empties them when told to replace.
     2. Reads each MongoDB collection, turns every document into a row
        (filling in anything an older document is missing), and writes the
        rows in groups. A row the database refuses (a card whose binder is
        gone, a duplicate...) is NOT allowed to stop the copy: it is left
        out and written in the report with the reason.
     3. Leaves out things that have run out on their own anyway: expired
        logins, reset codes and wrong-password counts. The Scryfall notebook
        is not copied either: it fills itself again.
     4. CHECKS THE RESULT: for every account, counts its binders, cards (and
        how many copies they add up to), lists, decks and PRISM sets in
        MongoDB and in Postgres, and says exactly where they differ.
   The report holds only counts, table names, short ids and reasons: never
   an email, a name, a password or an address.
   The training photos and AI files are not part of this (they are files,
   and move on their own).
   ===================================================================== */

import { sql } from 'drizzle-orm';
import { pgError } from '../db/errors.js';
import {
  binderCards, binders, deckCards, decks, deletedLogins, listCards, lists, loginTries, passwordResets, prismSets, refreshTokens,
  userSettings, users,
} from '../db/schema.js';
import { COLLECTIONS } from '../models/collectionNames.js';
import { ALLOWED_ROLES } from './roles.js';

// How many rows to write in one statement
const BATCH = 500;

/* ---------------------------------------------------------------------
   SMALL HELPERS FOR TURNING A MONGODB VALUE INTO A POSTGRES ONE
   --------------------------------------------------------------------- */

// An id as text (MongoDB's ObjectId becomes its 24 letters and digits, so every link keeps working)
const idOf = (value) => (value === null || value === undefined ? '' : typeof value.toHexString === 'function' ? value.toHexString() : String(value));
// A date, or null
const dateOf = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
// A whole number, or the fallback
const intOf = (value, fallback) => (Number.isInteger(value) ? value : fallback);
// Text, or the fallback
const textOf = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
// A plain object (anything MongoDB stored as a map or a group) as JSON with nothing undefined in it, or null
const jsonOf = (value) => {
  if (value === null || value === undefined) return null;
  const plain = typeof value.toObject === 'function' ? value.toObject() : value;
  return typeof plain === 'object' ? JSON.parse(JSON.stringify(plain, (key, v) => (v instanceof Map ? Object.fromEntries(v) : v))) : null;
};
const objectOf = (value) => jsonOf(value) ?? {};
const arrayOf = (value) => (Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : []);

// The two dates every ordinary row has
const stamps = (doc) => {
  const created = dateOf(doc.createdAt) ?? new Date();
  return { createdAt: created, updatedAt: dateOf(doc.updatedAt) ?? created };
};

// The columns every kind of card row shares
function cardFields(doc) {
  return {
    name: textOf(doc.name),
    set: textOf(doc.set).toLowerCase(),
    number: textOf(doc.number),
    face: intOf(doc.face, 0),
    image: textOf(doc.image),
    lang: textOf(doc.lang, 'en') || 'en',
    count: intOf(doc.count, 1),
    foil: doc.foil === true,
    added: dateOf(doc.added),
    extra: doc.extra === undefined || doc.extra === null ? null : jsonOf(doc.extra),
  };
}

/* ---------------------------------------------------------------------
   TURNING EACH KIND OF DOCUMENT INTO A ROW
   Each gives { row } or { skip: "reason" } (a reason, never any personal detail).
   "known" holds the ids already copied, so a row whose owner or container is missing is left out with a reason
   (Postgres would refuse it anyway).
   --------------------------------------------------------------------- */

export const converters = {
  user(doc) {
    const email = textOf(doc.email).trim().toLowerCase();
    if (!email) return { skip: 'no email' };
    const password = typeof doc.password === 'string' && doc.password !== '' ? doc.password : null;
    const googleId = typeof doc.googleId === 'string' && doc.googleId !== '' ? doc.googleId : null;
    if (!password && !googleId) return { skip: 'no password and no Google id' };
    const roles = [...new Set((Array.isArray(doc.roles) ? doc.roles : []).filter((r) => ALLOWED_ROLES.includes(r)))];
    return {
      row: {
        id: idOf(doc._id),
        email,
        name: typeof doc.name === 'string' ? doc.name : null,
        username: textOf(doc.username).trim().toLowerCase() || email,
        password,
        googleId,
        roles,
        failedLogins: intOf(doc.failedLogins, 0),
        lockedUntil: dateOf(doc.lockedUntil),
        mustResetPassword: doc.mustResetPassword === true,
        resetEmailsSent: intOf(doc.resetEmailsSent, 0),
        resetEmailsSince: dateOf(doc.resetEmailsSince),
        cardSaves: intOf(doc.cardSaves, 0),
        settingsSavedAt: dateOf(doc.settingsSavedAt),
        lastAccessAt: dateOf(doc.lastAccessAt),
        ...stamps(doc),
      },
    };
  },

  settings(doc) {
    const settings = jsonOf(doc.settings);
    if (!settings || Object.keys(settings).length === 0) return { skip: 'no settings saved' };
    return { row: { user: idOf(doc._id), settings, updatedAt: dateOf(doc.settingsSavedAt) ?? new Date() } };
  },

  binder(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    return {
      row: {
        id: idOf(doc._id),
        owner: idOf(doc.owner),
        name: textOf(doc.name).trim(),
        nameLayout: doc.nameLayout === 'spine' ? 'spine' : 'front',
        color: typeof doc.color === 'string' && doc.color !== '' ? doc.color : null,
        cover: textOf(doc.cover, 'black') || 'black',
        pages: intOf(doc.pages, 10),
        pageLayout: textOf(doc.pageLayout, '4x4') || '4x4',
        ...stamps(doc),
      },
    };
  },

  binderCard(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    if (!known.binders.has(idOf(doc.binder))) return { skip: 'its binder was not copied' };
    return {
      row: {
        id: idOf(doc._id), owner: idOf(doc.owner), binder: idOf(doc.binder), page: intOf(doc.page, 0), pocket: intOf(doc.pocket, 0),
        ...cardFields(doc), ...stamps(doc),
      },
    };
  },

  list(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    return { row: { id: idOf(doc._id), owner: idOf(doc.owner), name: textOf(doc.name).trim(), ...stamps(doc) } };
  },

  listCard(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    if (!known.lists.has(idOf(doc.list))) return { skip: 'its list was not copied' };
    return {
      row: {
        id: idOf(doc._id), owner: idOf(doc.owner), list: idOf(doc.list), position: intOf(doc.position, -1),
        manaCost: textOf(doc.manaCost), typeLine: textOf(doc.typeLine), ...cardFields(doc), ...stamps(doc),
      },
    };
  },

  deck(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    return {
      row: {
        id: idOf(doc._id), owner: idOf(doc.owner), name: textOf(doc.name).trim(), format: textOf(doc.format, 'commander') || 'commander',
        bracket: Number.isInteger(doc.bracket) ? doc.bracket : null, ...stamps(doc),
      },
    };
  },

  deckCard(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    if (!known.decks.has(idOf(doc.deck))) return { skip: 'its deck was not copied' };
    return {
      row: {
        id: idOf(doc._id), owner: idOf(doc.owner), deck: idOf(doc.deck), position: intOf(doc.position, -1),
        manaCost: textOf(doc.manaCost), typeLine: textOf(doc.typeLine),
        zone: typeof doc.zone === 'string' && doc.zone !== '' ? doc.zone : null,
        slot: Number.isInteger(doc.slot) ? doc.slot : null,
        ...cardFields(doc), ...stamps(doc),
      },
    };
  },

  prismSet(doc, known) {
    if (!known.users.has(idOf(doc.owner))) return { skip: 'its account was not copied' };
    return {
      row: {
        id: idOf(doc._id), owner: idOf(doc.owner), clientId: textOf(doc.clientId), name: textOf(doc.name).trim(), corner: intOf(doc.corner, 0),
        decks: arrayOf(doc.decks), pins: arrayOf(doc.pins), painted: objectOf(doc.painted), scrape: objectOf(doc.scrape), names: objectOf(doc.names),
        editedAt: Number.isFinite(doc.editedAt) ? Math.max(0, Math.round(doc.editedAt)) : 0, ...stamps(doc),
      },
    };
  },

  refreshToken(doc, known, now) {
    const expiresAt = dateOf(doc.expiresAt);
    if (!expiresAt || expiresAt <= now) return { expired: true };
    if (!known.users.has(idOf(doc.user))) return { skip: 'its account was not copied' };
    return {
      row: {
        id: idOf(doc._id), user: idOf(doc.user), tokenHash: textOf(doc.tokenHash), family: textOf(doc.family),
        parent: typeof doc.parent === 'string' && doc.parent !== '' ? doc.parent : null,
        usedAt: dateOf(doc.usedAt), cancelledAt: dateOf(doc.cancelledAt), expiresAt, ...stamps(doc),
      },
    };
  },

  passwordReset(doc, known, now) {
    const expiresAt = dateOf(doc.expiresAt);
    if (!expiresAt || expiresAt <= now) return { expired: true };
    if (!known.users.has(idOf(doc.user))) return { skip: 'its account was not copied' };
    const codes = (Array.isArray(doc.codes) ? doc.codes : [])
      .filter((c) => typeof c?.hash === 'string' && dateOf(c.expiresAt))
      .map((c) => ({ hash: c.hash, expiresAt: dateOf(c.expiresAt).toISOString() }));
    return { row: { user: idOf(doc.user), codes, expiresAt, ...stamps(doc) } };
  },

  deletedLogin(doc, known, now) {
    const expiresAt = dateOf(doc.expiresAt);
    if (!expiresAt || expiresAt <= now) return { expired: true };
    return { row: { id: idOf(doc._id), tokenHash: textOf(doc.tokenHash), expiresAt, ...stamps(doc) } };
  },

  loginTry(doc, known, now) {
    const expiresAt = dateOf(doc.expiresAt);
    if (!expiresAt || expiresAt <= now) return { expired: true };
    return {
      row: {
        id: idOf(doc._id), key: textOf(doc.key), failedLogins: intOf(doc.failedLogins, 0), lockedUntil: dateOf(doc.lockedUntil),
        mustResetPassword: doc.mustResetPassword === true, expiresAt, ...stamps(doc),
      },
    };
  },
};

/* ---------------------------------------------------------------------
   THE STEPS, IN THE ORDER THEY MUST RUN (an account before its binders, a binder before its cards...)
   "from" is the MongoDB collection, "table" the Postgres table, "convert" one of the converters above and
   "remember" the set of ids to note down for the later steps.
   --------------------------------------------------------------------- */

const STEPS = [
  { name: 'users', from: COLLECTIONS.user, table: users, convert: 'user', remember: 'users' },
  // (Most accounts have no settings saved yet: that is normal, so it is not listed as a problem)
  { name: 'user_settings', from: COLLECTIONS.user, table: userSettings, convert: 'settings', quiet: true },
  { name: 'binders', from: COLLECTIONS.binder, table: binders, convert: 'binder', remember: 'binders' },
  { name: 'binder_cards', from: COLLECTIONS.card, table: binderCards, convert: 'binderCard' },
  { name: 'lists', from: COLLECTIONS.list, table: lists, convert: 'list', remember: 'lists' },
  { name: 'list_cards', from: COLLECTIONS.listCard, table: listCards, convert: 'listCard' },
  { name: 'decks', from: COLLECTIONS.deck, table: decks, convert: 'deck', remember: 'decks' },
  { name: 'deck_cards', from: COLLECTIONS.deckCard, table: deckCards, convert: 'deckCard' },
  { name: 'prism_sets', from: COLLECTIONS.prismSet, table: prismSets, convert: 'prismSet' },
  { name: 'refresh_tokens', from: COLLECTIONS.refreshToken, table: refreshTokens, convert: 'refreshToken' },
  { name: 'password_resets', from: COLLECTIONS.passwordReset, table: passwordResets, convert: 'passwordReset' },
  { name: 'deleted_logins', from: COLLECTIONS.deletedLogin, table: deletedLogins, convert: 'deletedLogin' },
  { name: 'login_tries', from: COLLECTIONS.loginTry, table: loginTries, convert: 'loginTry' },
];

// A short, safe reason from a database error (the name of the broken rule, never a value)
function reasonOf(err) {
  const original = pgError(err);
  return original?.constraint ? `rule "${original.constraint}"` : `database refused it (${original?.code ?? 'unknown'})`;
}

// Write rows in groups; if a group is refused, write that group's rows one by one so only the bad ones are left out
async function writeRows(pg, table, rows, report) {
  let copied = 0;
  for (let start = 0; start < rows.length; start += BATCH) {
    const slice = rows.slice(start, start + BATCH);
    try {
      await pg.insert(table).values(slice);
      copied += slice.length;
    } catch {
      for (const row of slice) {
        try {
          await pg.insert(table).values(row);
          copied += 1;
        } catch (err) {
          report.skipped.push({ table: report.current, id: String(row.id ?? row.user ?? '').slice(-6), reason: reasonOf(err) });
        }
      }
    }
  }
  return copied;
}

/* ---------------------------------------------------------------------
   THE COPY
   "mongo" is the open MongoDB database (only read from), "pg" the Drizzle database to write to.
   Options: dryRun (read and convert, write nothing), replace (empty the Postgres tables first).
   --------------------------------------------------------------------- */

export async function copyAll({ mongo, pg, dryRun = false, replace = false, now = new Date() }) {
  const report = { tables: {}, skipped: [], current: '', verification: null, dryRun };

  if (!dryRun) {
    const found = await pg.execute(sql`select count(*)::int as n from users`);
    if (found.rows[0].n > 0 && !replace) throw new Error('The Postgres tables are not empty. Run again with replace to empty them first.');
    if (replace) {
      await pg.execute(sql`truncate table users, scryfall_cache, login_tries, deleted_logins restart identity cascade`);
    }
  }

  const known = { users: new Set(), binders: new Set(), lists: new Set(), decks: new Set() };
  for (const step of STEPS) {
    report.current = step.name;
    const result = { read: 0, copied: 0, expired: 0, skipped: 0 };
    const rows = [];
    for await (const doc of mongo.collection(step.from).find({})) {
      result.read += 1;
      const converted = converters[step.convert](doc, known, now);
      if (converted.expired) { result.expired += 1; continue; }
      if (converted.skip) {
        result.skipped += 1;
        if (!step.quiet && report.skipped.length < 500) report.skipped.push({ table: step.name, id: idOf(doc._id).slice(-6), reason: converted.skip });
        continue;
      }
      rows.push(converted.row);
    }
    result.copied = dryRun ? rows.length : await writeRows(pg, step.table, rows, report);
    result.skipped += rows.length - result.copied;
    if (step.remember && !dryRun) {
      // Only the rows that really went in count for the later steps (a refused account's binders are then left out too)
      const present = await pg.execute(sql.raw(`select id from ${step.name}`));
      for (const row of present.rows) known[step.remember].add(row.id);
    } else if (step.remember) {
      for (const row of rows) known[step.remember].add(row.id);
    }
    report.tables[step.name] = result;
  }

  if (!dryRun) report.verification = await verify({ mongo, pg });
  // "ok" means every account came across and every count matches. Rows left out that belonged to no copied account
  // (like a binder whose owner no longer exists) are listed in the report but do not make it fail.
  report.ok = report.tables.users.skipped === 0 && (report.verification ? report.verification.mismatches.length === 0 : true);
  return report;
}

/* ---------------------------------------------------------------------
   CHECKING THE RESULT
   For every account that was copied, the same numbers are worked out from MongoDB and from Postgres, and
   compared: binders, binder cards and the copies they add up to, lists and list cards, decks and deck cards,
   PRISM sets. Anything that differs is listed (by the last 6 characters of the account id).
   --------------------------------------------------------------------- */

async function mongoCounts(mongo) {
  const groupBy = async (collection, field, sumCount = false) => {
    const found = await mongo.collection(collection).aggregate([
      { $group: { _id: `$${field}`, rows: { $sum: 1 }, copies: { $sum: sumCount ? { $ifNull: ['$count', 1] } : 0 } } },
    ]).toArray();
    return new Map(found.map((row) => [idOf(row._id), { rows: row.rows, copies: row.copies }]));
  };
  return {
    binders: await groupBy(COLLECTIONS.binder, 'owner'),
    binderCards: await groupBy(COLLECTIONS.card, 'owner', true),
    lists: await groupBy(COLLECTIONS.list, 'owner'),
    listCards: await groupBy(COLLECTIONS.listCard, 'owner', true),
    decks: await groupBy(COLLECTIONS.deck, 'owner'),
    deckCards: await groupBy(COLLECTIONS.deckCard, 'owner', true),
    prismSets: await groupBy(COLLECTIONS.prismSet, 'owner'),
  };
}

async function pgCounts(pg) {
  const groupBy = async (table, sumCount = false) => {
    const found = await pg.execute(sql.raw(`select owner, count(*)::int as rows, ${sumCount ? 'coalesce(sum(count), 0)::int' : '0'} as copies from ${table} group by owner`));
    return new Map(found.rows.map((row) => [row.owner, { rows: row.rows, copies: row.copies }]));
  };
  return {
    binders: await groupBy('binders'),
    binderCards: await groupBy('binder_cards', true),
    lists: await groupBy('lists'),
    listCards: await groupBy('list_cards', true),
    decks: await groupBy('decks'),
    deckCards: await groupBy('deck_cards', true),
    prismSets: await groupBy('prism_sets'),
  };
}

export async function verify({ mongo, pg }) {
  const [fromMongo, fromPg] = [await mongoCounts(mongo), await pgCounts(pg)];
  const accounts = (await pg.execute(sql`select id from users`)).rows.map((row) => row.id);
  const empty = { rows: 0, copies: 0 };
  const mismatches = [];
  const totals = { mongo: { binderCopies: 0, listCopies: 0, deckCopies: 0 }, postgres: { binderCopies: 0, listCopies: 0, deckCopies: 0 } };
  for (const account of accounts) {
    for (const kind of Object.keys(fromMongo)) {
      const a = fromMongo[kind].get(account) ?? empty;
      const b = fromPg[kind].get(account) ?? empty;
      if (a.rows !== b.rows || a.copies !== b.copies) mismatches.push({ account: account.slice(-6), kind, mongo: a, postgres: b });
    }
    totals.mongo.binderCopies += (fromMongo.binderCards.get(account) ?? empty).copies;
    totals.mongo.listCopies += (fromMongo.listCards.get(account) ?? empty).copies;
    totals.mongo.deckCopies += (fromMongo.deckCards.get(account) ?? empty).copies;
    totals.postgres.binderCopies += (fromPg.binderCards.get(account) ?? empty).copies;
    totals.postgres.listCopies += (fromPg.listCards.get(account) ?? empty).copies;
    totals.postgres.deckCopies += (fromPg.deckCards.get(account) ?? empty).copies;
  }
  return { accounts: accounts.length, mismatches, totals };
}
