/* =====================================================================
   ACCOUNTS IN POSTGRES: THE ONE PLACE THAT READS AND WRITES THEM
   Everything about accounts goes through the functions here: the account
   itself, its settings, "stay signed in" tokens, password-reset codes,
   the count of wrong passwords, and the fingerprints kept for deleted
   accounts. The routes (routes/auth.js, routes/admin.js, ...) call these
   instead of talking to the database themselves, so the database rules
   are in one place.
   Notes:
   - An account row is handed back as a plain object. It carries "_id" as
     well as "id" (the same text) because older code and tests still say _id.
   - The password is part of a row found with findUser...(). List
     functions leave it out. Routes never send a whole row to a person;
     they pick the safe fields by hand (see utils/tokens.js).
   - Several functions do their check AND their change as ONE statement
     (like counting a wrong password), so requests arriving at the same
     instant can never both slip through.
   ===================================================================== */

import bcrypt from 'bcryptjs';
import { and, asc, eq, gt, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { ALLOWED_ROLES } from '../utils/roles.js';
import { db } from './client.js';
import { uniqueViolation } from './errors.js';
import {
  deletedLogins, loginTries, passwordResets, refreshTokens, userSettings, users,
} from './schema.js';

// A username is 3 to 30 letters, digits, dots, underscores or dashes (or, for an account that did not choose one, its email)
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;

// A row with "_id" added (see the note at the top), or null
const withId = (row) => (row ? { ...row, _id: row.id } : null);

// Something the caller did wrong, with a message that is safe to show
export class AccountProblem extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'AccountProblem';
    this.field = field;
  }
}

/* ---------------------------------------------------------------------
   FINDING ACCOUNTS
   --------------------------------------------------------------------- */

export async function findUserById(id) {
  if (typeof id !== 'string' || id === '') return null;
  const [row] = await db().select().from(users).where(eq(users.id, id)).limit(1);
  return withId(row);
}

// By username OR email (both are looked up in lower case)
export async function findUserByLogin(name) {
  const lower = String(name).trim().toLowerCase();
  const [row] = await db().select().from(users)
    .where(or(sql`lower(${users.username}) = ${lower}`, sql`lower(${users.email}) = ${lower}`)).limit(1);
  return withId(row);
}

export async function findUserByEmail(email) {
  const lower = String(email).trim().toLowerCase();
  const [row] = await db().select().from(users).where(sql`lower(${users.email}) = ${lower}`).limit(1);
  return withId(row);
}

export async function findUserByGoogleId(googleId) {
  const [row] = await db().select().from(users).where(eq(users.googleId, googleId)).limit(1);
  return withId(row);
}

export async function emailTaken(email) {
  return !!(await findUserByEmail(email));
}

// Give an account that never chose a username (its username is still its email) the one it picked.
// Gives the changed account, or null if it already had a chosen one. A taken name throws an AccountProblem.
export async function chooseUsername(userId, username) {
  try {
    const [row] = await db().update(users).set({ username, updatedAt: new Date() })
      .where(and(eq(users.id, userId), sql`lower(${users.username}) = lower(${users.email})`)).returning();
    return withId(row);
  } catch (err) {
    if (uniqueViolation(err) === null) throw err;
    throw new AccountProblem('Username already taken', 'username');
  }
}

export async function usernameTaken(username) {
  const lower = String(username).trim().toLowerCase();
  const [row] = await db().select({ id: users.id }).from(users).where(sql`lower(${users.username}) = ${lower}`).limit(1);
  return !!row;
}

/* ---------------------------------------------------------------------
   MAKING AND CHANGING ACCOUNTS
   --------------------------------------------------------------------- */

// Make an account. The password arrives as typed and is scrambled here. No username chosen means "use my email".
// If the email, username or Google id is already used, throws an AccountProblem saying which.
export async function createUser({ email, password, name, username, googleId, roles = [] }) {
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const cleanUsername = String(username ?? '').trim().toLowerCase() || cleanEmail;
  if (cleanUsername !== cleanEmail && !USERNAME_PATTERN.test(cleanUsername)) {
    throw new AccountProblem('Username must be 3 to 30 letters, numbers, dots, underscores or dashes', 'username');
  }
  if (!Array.isArray(roles) || !roles.every((r) => ALLOWED_ROLES.includes(r)) || new Set(roles).size !== roles.length) {
    throw new AccountProblem('Rights must be prism, aiscan, trainer or admin, each at most once', 'roles');
  }
  if (!googleId && (typeof password !== 'string' || password.length < 12 || password.length > 72)) {
    throw new AccountProblem(password ? 'Password must be 12 to 72 characters long' : 'Password is required', 'password');
  }
  try {
    const [row] = await db().insert(users).values({
      email: cleanEmail,
      username: cleanUsername,
      name: name === undefined || name === null ? null : String(name).trim(),
      password: password ? await bcrypt.hash(password, 10) : null,
      googleId: googleId ?? null,
      roles,
    }).returning();
    return withId(row);
  } catch (err) {
    const rule = uniqueViolation(err);
    if (rule === null) throw err;
    if (rule.includes('username')) throw new AccountProblem('Username already taken', 'username');
    if (rule.includes('google')) throw new AccountProblem('That Google account already has an account', 'googleId');
    throw new AccountProblem('Email already registered', 'email');
  }
}

// Join a Google id to an account
export async function setGoogleId(id, googleId) {
  await db().update(users).set({ googleId, updatedAt: new Date() }).where(eq(users.id, id));
}

// A new password (as typed; scrambled here). It also lifts any pause from too many wrong passwords.
export async function setPassword(id, plain) {
  await db().update(users).set({
    password: await bcrypt.hash(plain, 10),
    failedLogins: 0,
    lockedUntil: null,
    mustResetPassword: false,
    updatedAt: new Date(),
  }).where(eq(users.id, id));
}

// A right password was typed: the count of wrong ones starts again from nothing
export async function clearWrongPasswords(id) {
  await db().update(users).set({ failedLogins: 0, lockedUntil: null, mustResetPassword: false }).where(eq(users.id, id));
}

// Write down that this account was just used
export async function touchLastAccess(id) {
  await db().update(users).set({ lastAccessAt: new Date() }).where(eq(users.id, id));
}

export async function deleteUserRow(id) {
  await db().delete(users).where(eq(users.id, id));
}

/* ---------------------------------------------------------------------
   COUNTING WRONG PASSWORDS AND "FORGOT" EMAILS (each one atomic)
   --------------------------------------------------------------------- */

// Count ONE login try on an account, in ONE statement, BEFORE the password's answer is given:
// "add one to the tries in a row, unless the account is paused. If that makes 5 (or 10, 15...), start a pause."
// Gives null when the try may go ahead, or the minutes left of a pause.
export async function countUserLoginTry(id, { wrongBeforeLock, lockMinutes }) {
  const now = new Date();
  const lockUntil = new Date(now.getTime() + lockMinutes * 60 * 1000);
  const counted = await db().execute(sql`
    update users set
      failed_logins = failed_logins + 1,
      locked_until = case when (failed_logins + 1) % ${wrongBeforeLock} = 0 then ${lockUntil.toISOString()}::timestamptz else locked_until end
    where id = ${id} and (locked_until is null or locked_until <= ${now.toISOString()}::timestamptz)
    returning id`);
  if (counted.rows.length > 0) return null;
  const [state] = await db().select({ lockedUntil: users.lockedUntil }).from(users).where(eq(users.id, id));
  return minutesLeft(state?.lockedUntil);
}

// The same for a typed name that has NO account (so a made-up name is paused and answered exactly like a real one).
// "key" is the fingerprint of the name. The row is made the first time and deletes after 30 days of no tries.
export async function countNameLoginTry(key, { wrongBeforeLock, lockMinutes }) {
  const now = new Date();
  const lockUntil = new Date(now.getTime() + lockMinutes * 60 * 1000);
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const counted = await db().execute(sql`
    insert into login_tries (id, key, failed_logins, expires_at)
    values (substr(replace(gen_random_uuid()::text, '-', ''), 1, 24), ${key}, 1, ${expires.toISOString()}::timestamptz)
    on conflict (key) do update set
      failed_logins = login_tries.failed_logins + 1,
      locked_until = case when (login_tries.failed_logins + 1) % ${wrongBeforeLock} = 0 then ${lockUntil.toISOString()}::timestamptz else login_tries.locked_until end,
      expires_at = ${expires.toISOString()}::timestamptz,
      updated_at = now()
    where login_tries.locked_until is null or login_tries.locked_until <= ${now.toISOString()}::timestamptz
    returning id`);
  if (counted.rows.length > 0) return null;
  const [state] = await db().select({ lockedUntil: loginTries.lockedUntil }).from(loginTries).where(eq(loginTries.key, key));
  return minutesLeft(state?.lockedUntil);
}

// Whole minutes left of a pause (at least 1)
function minutesLeft(lockedUntil) {
  const left = lockedUntil ? lockedUntil.getTime() - Date.now() : 0;
  return Math.max(1, Math.ceil(left / 60000));
}

// May this account be sent another "forgot password" email right now? Counts it if so, in one statement each
// way, so requests arriving at the same instant can't all slip under the cap.
export async function countResetEmail(id, perHour) {
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const more = await db().execute(sql`
    update users set reset_emails_sent = reset_emails_sent + 1
    where id = ${id} and reset_emails_since > ${hourAgo.toISOString()}::timestamptz and reset_emails_sent < ${perHour}
    returning id`);
  if (more.rows.length > 0) return true;
  const fresh = await db().execute(sql`
    update users set reset_emails_since = ${now.toISOString()}::timestamptz, reset_emails_sent = 1
    where id = ${id} and (reset_emails_since is null or reset_emails_since <= ${hourAgo.toISOString()}::timestamptz)
    returning id`);
  return fresh.rows.length > 0;
}

/* ---------------------------------------------------------------------
   RIGHTS (ROLES) AND THE ADMIN PAGE'S LIST OF PEOPLE
   --------------------------------------------------------------------- */

// One page of accounts, oldest first, with only the fields that are safe to show (never the password)
export async function listPeople({ skip, limit }) {
  const rows = await db().select({
    id: users.id, email: users.email, username: users.username, name: users.name, roles: users.roles,
    createdAt: users.createdAt, lastAccessAt: users.lastAccessAt,
  }).from(users).orderBy(asc(users.createdAt), asc(users.id)).offset(skip).limit(limit);
  // (An account never used has no last-access time at all, rather than an empty one)
  return rows.map((row) => ({ ...row, _id: row.id, lastAccessAt: row.lastAccessAt ?? undefined }));
}

export async function countPeople() {
  const result = await db().execute(sql`select count(*)::int as n from users`);
  return result.rows[0].n;
}

export async function countWithRole(role) {
  const result = await db().execute(sql`select count(*)::int as n from users where ${role} = any(roles)`);
  return result.rows[0].n;
}

export async function setRoles(id, roles) {
  await db().update(users).set({ roles, updatedAt: new Date() }).where(eq(users.id, id));
}

export async function removeRole(id, role) {
  await db().execute(sql`update users set roles = array_remove(roles, ${role}), updated_at = now() where id = ${id}`);
}

/* ---------------------------------------------------------------------
   SETTINGS THAT FOLLOW THE ACCOUNT
   --------------------------------------------------------------------- */

// The saved settings and when they were saved, as { settings, settingsSavedAt } (settings is {} before the first save)
export async function getSettings(id) {
  const [account] = await db().select({ savedAt: users.settingsSavedAt }).from(users).where(eq(users.id, id));
  const [row] = await db().select().from(userSettings).where(eq(userSettings.user, id));
  return { settings: row?.settings ?? {}, settingsSavedAt: account?.savedAt ?? undefined };
}

// Save the settings as a whole and note the time
export async function saveSettings(id, settings) {
  const now = new Date();
  await db().transaction(async (tx) => {
    await tx.insert(userSettings).values({ user: id, settings, updatedAt: now })
      .onConflictDoUpdate({ target: userSettings.user, set: { settings, updatedAt: now } });
    await tx.update(users).set({ settingsSavedAt: now }).where(eq(users.id, id));
  });
  return { settings, settingsSavedAt: now };
}

/* ---------------------------------------------------------------------
   "STAY SIGNED IN" TOKENS (only fingerprints are kept)
   --------------------------------------------------------------------- */

export async function addRefreshToken({ user, tokenHash, family, parent = null, expiresAt }) {
  await db().insert(refreshTokens).values({ user, tokenHash, family, parent, expiresAt });
}

export async function findRefreshToken(tokenHash) {
  const [row] = await db().select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash)).limit(1);
  return row ?? null;
}

export async function refreshTokenExists(tokenHash) {
  return !!(await findRefreshToken(tokenHash));
}

// CLAIM a token that has never been used or cancelled, in one statement: when two requests arrive with it at
// the same instant only one gets true.
export async function claimRefreshToken(tokenHash) {
  const claimed = await db().update(refreshTokens).set({ usedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.usedAt), isNull(refreshTokens.cancelledAt)))
    .returning({ id: refreshTokens.id });
  return claimed.length > 0;
}

// Has another token handed out in place of the same older one (not this one) been used?
export async function otherReplacementUsed(parent, exceptHash) {
  const rows = await db().select({ id: refreshTokens.id }).from(refreshTokens)
    .where(and(eq(refreshTokens.parent, parent), ne(refreshTokens.tokenHash, exceptHash), sql`${refreshTokens.usedAt} is not null`)).limit(1);
  return rows.length > 0;
}

// Cancel the unused tokens handed out in place of the same older one (all but this one)
export async function cancelOtherReplacements(parent, exceptHash) {
  await db().update(refreshTokens).set({ cancelledAt: new Date() })
    .where(and(eq(refreshTokens.parent, parent), ne(refreshTokens.tokenHash, exceptHash), isNull(refreshTokens.usedAt), isNull(refreshTokens.cancelledAt)));
}

// Has a token handed out in place of this one been used?
export async function replacementUsed(parentHash) {
  const rows = await db().select({ id: refreshTokens.id }).from(refreshTokens)
    .where(and(eq(refreshTokens.parent, parentHash), sql`${refreshTokens.usedAt} is not null`)).limit(1);
  return rows.length > 0;
}

// Cancel the unused tokens handed out in place of this one
export async function cancelReplacements(parentHash) {
  await db().update(refreshTokens).set({ cancelledAt: new Date() })
    .where(and(eq(refreshTokens.parent, parentHash), isNull(refreshTokens.usedAt), isNull(refreshTokens.cancelledAt)));
}

export async function deleteRefreshTokenFamily(family) {
  await db().delete(refreshTokens).where(eq(refreshTokens.family, family));
}

export async function deleteRefreshToken(tokenHash) {
  await db().delete(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
}

export async function deleteUserRefreshTokens(userId) {
  await db().delete(refreshTokens).where(eq(refreshTokens.user, userId));
}

export async function userRefreshTokens(userId) {
  return db().select({ tokenHash: refreshTokens.tokenHash, expiresAt: refreshTokens.expiresAt }).from(refreshTokens).where(eq(refreshTokens.user, userId));
}

/* ---------------------------------------------------------------------
   FINGERPRINTS KEPT FOR DELETED ACCOUNTS
   --------------------------------------------------------------------- */

export async function addDeletedLogins(list) {
  if (list.length === 0) return;
  await db().insert(deletedLogins).values(list.map((l) => ({ tokenHash: l.tokenHash, expiresAt: l.expiresAt }))).onConflictDoNothing();
}

export async function deletedLoginActive(tokenHash) {
  const rows = await db().select({ id: deletedLogins.id }).from(deletedLogins)
    .where(and(eq(deletedLogins.tokenHash, tokenHash), gt(deletedLogins.expiresAt, new Date()))).limit(1);
  return rows.length > 0;
}

/* ---------------------------------------------------------------------
   PASSWORD-RESET CODES (only fingerprints are kept)
   --------------------------------------------------------------------- */

// ADD a code to the account's working codes. The earlier ones keep working (so asking again can't be used to
// cancel somebody's code); only the newest "keep" are kept.
export async function addResetCode(userId, hash, expiresAt, keep) {
  const entry = JSON.stringify([{ hash, expiresAt: expiresAt.toISOString() }]);
  await db().execute(sql`
    insert into password_resets (user_id, codes, expires_at)
    values (${userId}, ${entry}::jsonb, ${expiresAt.toISOString()}::timestamptz)
    on conflict (user_id) do update set
      codes = (
        select coalesce(jsonb_agg(e order by n), '[]'::jsonb)
        from (select e, n from jsonb_array_elements(password_resets.codes || ${entry}::jsonb) with ordinality as t(e, n) order by n desc limit ${keep}) kept
      ),
      expires_at = ${expiresAt.toISOString()}::timestamptz,
      updated_at = now()`);
}

// The account's reset codes as [{ hash, expiresAt (a Date) }], or null when it has none
export async function findResetCodes(userId) {
  const [row] = await db().select().from(passwordResets).where(eq(passwordResets.user, userId)).limit(1);
  if (!row) return null;
  return (row.codes ?? []).map((c) => ({ hash: c.hash, expiresAt: new Date(c.expiresAt) }));
}

export async function deleteResetCodes(userId) {
  await db().delete(passwordResets).where(eq(passwordResets.user, userId));
}

/* ---------------------------------------------------------------------
   CLEANING UP EXPIRED ROWS
   MongoDB deleted these by itself on a clock. Postgres doesn't, so this is
   called when a real person is using the app (a sign-in), never on a timer,
   so the database can sleep when nobody is around.
   --------------------------------------------------------------------- */

export async function deleteExpiredAccountRows() {
  const now = new Date();
  await Promise.all([
    db().delete(refreshTokens).where(lte(refreshTokens.expiresAt, now)),
    db().delete(deletedLogins).where(lte(deletedLogins.expiresAt, now)),
    db().delete(passwordResets).where(lte(passwordResets.expiresAt, now)),
    db().delete(loginTries).where(lte(loginTries.expiresAt, now)),
  ]);
}
