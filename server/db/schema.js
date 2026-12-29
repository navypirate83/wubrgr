/* =====================================================================
   THE DATABASE TABLES (PostgreSQL, described with Drizzle)
   This file is the plan of every table the server keeps: what each
   column holds and what rules the database itself enforces. The tables
   are built from it by "migrations" (see server/drizzle/ and
   docs/postgres-move.md).

   Words used below:
   - table:       like a spreadsheet tab, one row per thing
   - primary key: the column that names a row (its id, never repeated)
   - foreign key: a column that points at a row in another table. The
                  database refuses a pointer to a row that does not exist.
   - "on delete cascade": when the row pointed at is deleted, the rows
                  pointing at it are deleted too. It is used ONLY where a
                  row belongs to its container (a binder's own cards, an
                  account's own data). Cards in a deck and cards in a
                  binder are separate rows with NO link between them.
   - unique:      the database refuses a second row with the same value
   - check:       a rule about a value (like "copies are 1 to 999")
   - index:       a lookup shortcut that makes searches fast

   Ids are text, in the same shape MongoDB made (24 letters and digits), so
   accounts moved from MongoDB keep every id they have now.
   ===================================================================== */

import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, vector,
} from 'drizzle-orm/pg-core';

/* ---------------------------------------------------------------------
   SMALL HELPERS
   --------------------------------------------------------------------- */

// The id column every table starts with. The DATABASE makes the id itself (24 hex characters cut from a random
// uuid), so a row added by any program, not only this one, always gets one.
const id = () => text('id').primaryKey().default(sql`substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)`);

// A date and time column (with the time zone, so nothing is ever ambiguous)
const when = (name) => timestamp(name, { withTimezone: true, mode: 'date' });

// The two dates every ordinary row has: when it was made and last changed
const stamps = () => ({
  createdAt: when('created_at').notNull().defaultNow(),
  updatedAt: when('updated_at').notNull().defaultNow(),
});

// A column that points at an account. Deleting the account deletes these rows.
const ownerColumn = () => text('owner').notNull().references(() => users.id, { onDelete: 'cascade' });

// The columns every kind of card row shares (a card in a binder, a list or a deck)
const cardColumns = () => ({
  name: text('name').notNull(),
  set: text('set').notNull().default(''),
  number: text('number').notNull().default(''),
  face: integer('face').notNull().default(0),
  image: text('image').notNull(),
  lang: text('lang').notNull().default('en'),
  count: integer('count').notNull().default(1),
  foil: boolean('foil').notNull().default(false),
  added: when('added'),
  // Small notes such as condition: { "Condition": "NM", ... } (every value is text)
  extra: jsonb('extra'),
});

// The rules every kind of card row shares, written once. "prefix" keeps each table's rule names different.
const cardChecks = (prefix, t) => [
  check(`${prefix}_name_length`, sql`char_length(${t.name}) between 1 and 200`),
  check(`${prefix}_set_length`, sql`char_length(${t.set}) <= 10`),
  check(`${prefix}_number_length`, sql`char_length(${t.number}) <= 20`),
  check(`${prefix}_face`, sql`${t.face} in (0, 1)`),
  check(`${prefix}_image_https`, sql`${t.image} like 'https://%' and char_length(${t.image}) <= 500`),
  check(`${prefix}_lang_length`, sql`char_length(${t.lang}) between 1 and 10`),
  check(`${prefix}_count`, sql`${t.count} between 1 and 999`),
];

/* ---------------------------------------------------------------------
   ACCOUNTS
   --------------------------------------------------------------------- */

// One account. Everything else points back here.
export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  name: text('name'),
  username: text('username').notNull(),
  // The password, scrambled (bcrypt). Empty for an account that only uses Google.
  password: text('password'),
  googleId: text('google_id'),
  // The special rights this account has: some of prism, aiscan, trainer, admin
  roles: text('roles').array().notNull().default(sql`'{}'::text[]`),
  failedLogins: integer('failed_logins').notNull().default(0),
  lockedUntil: when('locked_until'),
  mustResetPassword: boolean('must_reset_password').notNull().default(false),
  resetEmailsSent: integer('reset_emails_sent').notNull().default(0),
  resetEmailsSince: when('reset_emails_since'),
  cardSaves: integer('card_saves').notNull().default(0),
  settingsSavedAt: when('settings_saved_at'),
  lastAccessAt: when('last_access_at'),
  ...stamps(),
}, (t) => [
  // One account per email and one per username (capitals don't matter)
  uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
  uniqueIndex('users_username_unique').on(sql`lower(${t.username})`),
  // One account per Google id (accounts without one don't count)
  uniqueIndex('users_google_id_unique').on(t.googleId).where(sql`${t.googleId} is not null`),
  // A password must exist unless the account signs in with Google
  check('users_has_a_way_in', sql`${t.password} is not null or ${t.googleId} is not null`),
  check('users_email_length', sql`char_length(${t.email}) <= 254`),
  check('users_name_length', sql`${t.name} is null or char_length(${t.name}) <= 100`),
  check('users_roles_allowed', sql`${t.roles} <@ array['prism','aiscan','trainer','admin']::text[]`),
]);

// The settings that follow an account (theme, price store, sorts, cards across...).
// They are only ever read and saved as a whole, so they live in one box (the server checks every value).
export const userSettings = pgTable('user_settings', {
  user: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  settings: jsonb('settings').notNull().default(sql`'{}'::jsonb`),
  updatedAt: when('updated_at').notNull().defaultNow(),
});

// "Stay signed in": one row per login token. Only a fingerprint is kept, never the token.
export const refreshTokens = pgTable('refresh_tokens', {
  id: id(),
  user: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  // Shared by every token of one login; the one a token replaced
  family: text('family').notNull(),
  parent: text('parent'),
  usedAt: when('used_at'),
  cancelledAt: when('cancelled_at'),
  expiresAt: when('expires_at').notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('refresh_tokens_hash_unique').on(t.tokenHash),
  index('refresh_tokens_user').on(t.user),
  index('refresh_tokens_family').on(t.family),
  index('refresh_tokens_expires').on(t.expiresAt),
]);

// When an account is deleted, its logins' fingerprints are kept here (nothing else: no name,
// email or account id) so a device still holding one is told "This account was deleted".
export const deletedLogins = pgTable('deleted_logins', {
  id: id(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: when('expires_at').notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('deleted_logins_hash_unique').on(t.tokenHash),
  index('deleted_logins_expires').on(t.expiresAt),
]);

// The emailed reset codes: one row per account, up to 5 codes at once (each one a fingerprint and an end time)
export const passwordResets = pgTable('password_resets', {
  user: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  codes: jsonb('codes').notNull().default(sql`'[]'::jsonb`),
  expiresAt: when('expires_at').notNull(),
  ...stamps(),
}, (t) => [
  index('password_resets_expires').on(t.expiresAt),
]);

// Wrong passwords typed for names that have no account (so a guesser learns nothing). No owner.
export const loginTries = pgTable('login_tries', {
  id: id(),
  key: text('key').notNull(),
  failedLogins: integer('failed_logins').notNull().default(0),
  lockedUntil: when('locked_until'),
  mustResetPassword: boolean('must_reset_password').notNull().default(false),
  expiresAt: when('expires_at').notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('login_tries_key_unique').on(t.key),
  index('login_tries_expires').on(t.expiresAt),
]);

/* ---------------------------------------------------------------------
   BINDERS AND THEIR CARDS
   --------------------------------------------------------------------- */

// One binder
export const binders = pgTable('binders', {
  id: id(),
  owner: ownerColumn(),
  name: text('name').notNull(),
  // Where the name is written on the cover: across the front, or along the spine
  nameLayout: text('name_layout').notNull().default('front'),
  // The cover symbol, like W or set:lea (may be empty)
  color: text('color'),
  // The cover color: a color name or #rrggbb
  cover: text('cover').notNull().default('black'),
  // (pages and pageLayout are only for older installed apps and .csv files: a binder has no size limit)
  pages: integer('pages').notNull().default(10),
  pageLayout: text('page_layout').notNull().default('4x4'),
  ...stamps(),
}, (t) => [
  // One binder name per owner (capitals don't matter)
  uniqueIndex('binders_owner_name_unique').on(t.owner, sql`lower(${t.name})`),
  check('binders_name_length', sql`char_length(${t.name}) between 1 and 60`),
  check('binders_name_layout', sql`${t.nameLayout} in ('front', 'spine')`),
  check('binders_pages', sql`${t.pages} between 1 and 100000`),
  check('binders_page_layout', sql`${t.pageLayout} ~ '^[0-9]{1,2}x[0-9]{1,2}$'`),
]);

// One card in a binder. "page" and "pocket" are left over from when binders had pages of pockets:
// the app no longer shows them, but together they keep the cards in order, and older installed apps
// and .csv files still use them. No two cards of a binder may have the same pair.
export const binderCards = pgTable('binder_cards', {
  id: id(),
  owner: ownerColumn(),
  // Deleting a binder deletes its own cards
  binder: text('binder_id').notNull().references(() => binders.id, { onDelete: 'cascade' }),
  page: integer('page').notNull(),
  pocket: integer('pocket').notNull(),
  ...cardColumns(),
  ...stamps(),
}, (t) => [
  uniqueIndex('binder_cards_pocket_unique').on(t.binder, t.page, t.pocket),
  index('binder_cards_owner_name').on(t.owner, t.name),
  check('binder_cards_page', sql`${t.page} >= 1`),
  check('binder_cards_pocket', sql`${t.pocket} >= 1`),
  ...cardChecks('binder_cards', t),
]);

/* ---------------------------------------------------------------------
   LISTS AND THEIR CARDS
   --------------------------------------------------------------------- */

// One named list of cards
export const lists = pgTable('lists', {
  id: id(),
  owner: ownerColumn(),
  name: text('name').notNull(),
  // How the list's notebook looks, the same three things a binder has: where the name is written
  // (across the front, or up the left side), the cover symbol (may be empty) and the cover color
  nameLayout: text('name_layout').notNull().default('front'),
  color: text('color'),
  cover: text('cover').notNull().default('black'),
  ...stamps(),
}, (t) => [
  uniqueIndex('lists_owner_name_unique').on(t.owner, sql`lower(${t.name})`),
  check('lists_name_length', sql`char_length(${t.name}) between 1 and 100`),
  check('lists_name_layout', sql`${t.nameLayout} in ('front', 'spine')`),
]);

// One card on a list (in the order it was added: position 0, 1, 2...)
export const listCards = pgTable('list_cards', {
  id: id(),
  owner: ownerColumn(),
  list: text('list_id').notNull().references(() => lists.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  manaCost: text('mana_cost').notNull().default(''),
  typeLine: text('type_line').notNull().default(''),
  ...cardColumns(),
  ...stamps(),
}, (t) => [
  uniqueIndex('list_cards_position_unique').on(t.list, t.position),
  index('list_cards_owner').on(t.owner),
  check('list_cards_position', sql`${t.position} >= 0`),
  check('list_cards_mana_cost_length', sql`char_length(${t.manaCost}) <= 100`),
  check('list_cards_type_line_length', sql`char_length(${t.typeLine}) <= 200`),
  ...cardChecks('list_cards', t),
]);

/* ---------------------------------------------------------------------
   DECKS AND THEIR CARDS
   --------------------------------------------------------------------- */

// One deck in one format (the code checks the format against the list of 16)
export const decks = pgTable('decks', {
  id: id(),
  owner: ownerColumn(),
  name: text('name').notNull(),
  format: text('format').notNull().default('commander'),
  bracket: integer('bracket'),
  ...stamps(),
}, (t) => [
  uniqueIndex('decks_owner_name_unique').on(t.owner, sql`lower(${t.name})`),
  check('decks_name_length', sql`char_length(${t.name}) between 1 and 100`),
  check('decks_bracket', sql`${t.bracket} is null or ${t.bracket} between 1 and 5`),
]);

// One card in a deck. It has NO link to the binder cards: "do I own it" is worked out by counting.
export const deckCards = pgTable('deck_cards', {
  id: id(),
  owner: ownerColumn(),
  deck: text('deck_id').notNull().references(() => decks.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  manaCost: text('mana_cost').notNull().default(''),
  typeLine: text('type_line').notNull().default(''),
  // Empty means the main deck; otherwise side, command or maybe
  zone: text('zone'),
  // 0 for the commander, 1 for the partner
  slot: integer('slot'),
  ...cardColumns(),
  ...stamps(),
}, (t) => [
  uniqueIndex('deck_cards_position_unique').on(t.deck, t.position),
  index('deck_cards_owner').on(t.owner),
  check('deck_cards_position', sql`${t.position} >= 0`),
  check('deck_cards_zone', sql`${t.zone} is null or ${t.zone} in ('side', 'command', 'maybe')`),
  check('deck_cards_slot', sql`${t.slot} is null or ${t.slot} in (0, 1)`),
  check('deck_cards_mana_cost_length', sql`char_length(${t.manaCost}) <= 100`),
  check('deck_cards_type_line_length', sql`char_length(${t.typeLine}) <= 200`),
  ...cardChecks('deck_cards', t),
]);

/* ---------------------------------------------------------------------
   SHARE LINKS (a QR code to look at one binder, list or deck)
   One row while something is shared. The token is the secret part of the
   link: whoever has it can LOOK at that one thing, nothing more. Stopping
   the share deletes the row, so the old link stops working for good. A row
   points at exactly one binder, list or deck, and goes when that does.
   --------------------------------------------------------------------- */

export const shares = pgTable('shares', {
  id: id(),
  owner: ownerColumn(),
  token: text('token').notNull(),
  binder: text('binder_id').references(() => binders.id, { onDelete: 'cascade' }),
  list: text('list_id').references(() => lists.id, { onDelete: 'cascade' }),
  deck: text('deck_id').references(() => decks.id, { onDelete: 'cascade' }),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  uniqueIndex('shares_token_unique').on(t.token),
  // At most one link for each thing
  uniqueIndex('shares_binder_unique').on(t.binder),
  uniqueIndex('shares_list_unique').on(t.list),
  uniqueIndex('shares_deck_unique').on(t.deck),
  index('shares_owner').on(t.owner),
  check('shares_one_thing', sql`num_nonnulls(${t.binder}, ${t.list}, ${t.deck}) = 1`),
]);

/* ---------------------------------------------------------------------
   CHAT ASSISTANT SIGN-IN (OAuth, for the "chat door": see utils/oauth.js)
   A chat assistant (like Claude) signs in to a person's account WITHOUT ever
   seeing their password: the person says yes on our own page, and the
   assistant is handed a pair of tokens that only open the chat door.
   - oauth_clients: a chat app that has introduced itself (its name and the
     web addresses it may send people back to).
   - oauth_codes:   the short-lived, single-use "code" handed back after the
     person says yes. The assistant swaps it for tokens. Only a fingerprint
     (hash) of the code is kept.
   - oauth_grants:  one row per connection a person has allowed. This is the
     list the Settings screen shows; deleting a row disconnects at once.
   - oauth_tokens:  the tokens of a connection (a short one to use, a longer
     one to get a new short one). Only fingerprints are kept, never the token.
   Every one of these goes when its account does.
   --------------------------------------------------------------------- */

export const oauthClients = pgTable('oauth_clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  redirectUris: jsonb('redirect_uris').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
});

export const oauthCodes = pgTable('oauth_codes', {
  id: id(),
  codeHash: text('code_hash').notNull(),
  user: ownerColumn(),
  client: text('client_id').notNull().references(() => oauthClients.id, { onDelete: 'cascade' }),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge').notNull(),
  resource: text('resource').notNull(),
  usedAt: when('used_at'),
  expiresAt: when('expires_at').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  uniqueIndex('oauth_codes_hash_unique').on(t.codeHash),
  index('oauth_codes_expires').on(t.expiresAt),
]);

export const oauthGrants = pgTable('oauth_grants', {
  id: id(),
  user: ownerColumn(),
  client: text('client_id').notNull().references(() => oauthClients.id, { onDelete: 'cascade' }),
  resource: text('resource').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  index('oauth_grants_user').on(t.user),
]);

export const oauthTokens = pgTable('oauth_tokens', {
  id: id(),
  grant: text('grant_id').notNull().references(() => oauthGrants.id, { onDelete: 'cascade' }),
  // "access" (opens the chat door) or "refresh" (swapped for a new pair)
  kind: text('kind').notNull(),
  tokenHash: text('token_hash').notNull(),
  usedAt: when('used_at'),
  expiresAt: when('expires_at').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  uniqueIndex('oauth_tokens_hash_unique').on(t.tokenHash),
  index('oauth_tokens_grant').on(t.grant),
  index('oauth_tokens_expires').on(t.expiresAt),
  check('oauth_tokens_kind', sql`${t.kind} in ('access', 'refresh')`),
]);

/* ---------------------------------------------------------------------
   LETTING A CHAT ASSISTANT CHANGE DECKS (see utils/chatDeckEdit.js)
   A chat assistant can only LOOK, unless the person switches editing on.
   These three tables hold the switches and what was changed. They are
   separate tables on purpose (nothing was added to "decks"), and they are
   only ever written by the app's own routes (routes/chatAccess.js) or by
   the chat door's edit tools: no chat tool can flip a switch.
   - chat_access:        one row per account: the master "Deck editing"
                         switch (off until the person turns it on) and
                         "may it make new decks".
   - deck_chat:          one row per deck that has anything to remember:
                         may a chat assistant change THIS deck, was it made
                         by one, and the deck's rules for chat (which cards
                         may be added, and a budget).
   - deck_chat_changes:  the latest changes a chat assistant made to a
                         deck or its rules, each with what was there just
                         before, so the person can undo it.
   Every one of these goes when its account or its deck does.
   --------------------------------------------------------------------- */

export const chatAccess = pgTable('chat_access', {
  owner: text('owner').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  deckEditing: boolean('deck_editing').notNull().default(false),
  newDecks: boolean('new_decks').notNull().default(true),
  updatedAt: when('updated_at').notNull().defaultNow(),
});

export const deckChat = pgTable('deck_chat', {
  deck: text('deck_id').primaryKey().references(() => decks.id, { onDelete: 'cascade' }),
  owner: ownerColumn(),
  editable: boolean('editable').notNull().default(false),
  madeByChat: boolean('made_by_chat').notNull().default(false),
  // { pool: 'any' | 'owned' | 'binders', binders: [binder ids], budget: a number or null, freeBasics: true or false }
  rules: jsonb('rules').notNull().default(sql`'{}'::jsonb`),
  updatedAt: when('updated_at').notNull().defaultNow(),
}, (t) => [
  index('deck_chat_owner').on(t.owner),
]);

export const deckChatChanges = pgTable('deck_chat_changes', {
  id: id(),
  owner: ownerColumn(),
  deck: text('deck_id').notNull().references(() => decks.id, { onDelete: 'cascade' }),
  // What was done, in words ("Added 2 cards"), and which chat app did it ("Claude")
  summary: text('summary').notNull(),
  madeBy: text('made_by').notNull().default(''),
  // The deck just before: { bracket, cards: [...] }
  before: jsonb('before').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  index('deck_chat_changes_deck').on(t.deck, t.createdAt),
  check('deck_chat_changes_summary_length', sql`char_length(${t.summary}) between 1 and 300`),
]);

/* ---------------------------------------------------------------------
   THE CHAT DOOR'S ACTIVITY LOG (see db/chatAudit.js)
   One line for every request a chat assistant makes at the chat door, and
   for every undo the person does: what was asked for, which deck it
   touched, what happened, and who did it. It is NOT the undo history above
   (deck_chat_changes keeps only the newest 10 and is emptied by Undo). This
   table is only ever added to. Lines older than a year are deleted, and
   all of an account's lines go when the account does.
   Deleting a deck does NOT delete its lines: the deck's name is copied into
   each line (deck_name), and there is deliberately no link to the decks table.
   - result: looked (read only), changed (a change landed), refused (nothing
     was changed) or undone (the person put a deck back)
   --------------------------------------------------------------------- */

export const chatAuditLog = pgTable('chat_audit_log', {
  id: id(),
  owner: ownerColumn(),
  // Who did it: the chat app's name ("Claude"), or "you, in the app" for an undo
  madeBy: text('made_by').notNull().default(''),
  // The ability asked for ("add_deck_cards"), or "undo"
  ability: text('ability').notNull(),
  // The deck it touched, by name as it was at the time ('' when it touched no deck)
  deckName: text('deck_name').notNull().default(''),
  // What happened, in words
  what: text('what').notNull(),
  result: text('result').notNull(),
  createdAt: when('created_at').notNull().defaultNow(),
}, (t) => [
  index('chat_audit_log_owner').on(t.owner, t.createdAt),
  check('chat_audit_log_result', sql`${t.result} in ('looked', 'changed', 'refused', 'undone')`),
  check('chat_audit_log_what_length', sql`char_length(${t.what}) between 1 and 300`),
]);

/* ---------------------------------------------------------------------
   GATEKEEPER RUNS
   --------------------------------------------------------------------- */

// What the photo Gatekeeper (a checker that runs on the owner's computer) found in each of its runs. Only the
// results are sent here, never the photos. It belongs to no account: only admins can read it.
export const gatekeeperRuns = pgTable('gatekeeper_runs', {
  id: id(),
  // The run's folder name on the computer: sending the same run again replaces its row
  name: text('name').notNull().unique(),
  ranAt: when('ran_at').notNull(),
  // false when the run failed or did not finish properly
  ok: boolean('ok').notNull().default(true),
  // What went wrong, one sentence each (empty when nothing did)
  problems: jsonb('problems').notNull().default(sql`'[]'::jsonb`),
  // One entry for each photo: its number, the verdict, the reason, and the real card if one was found
  items: jsonb('items').notNull().default(sql`'[]'::jsonb`),
  // Whether the owner has approved this run's photos, and the clean-answers-in-a-row count at that time
  approved: boolean('approved').notNull().default(false),
  streak: integer('streak').notNull().default(0),
  // When the computer last sent this run
  uploadedAt: when('uploaded_at').notNull().defaultNow(),
}, (t) => [
  index('gatekeeper_runs_ran_at').on(t.ranAt),
]);

/* ---------------------------------------------------------------------
   PRISM SETS
   --------------------------------------------------------------------- */

// A set of Commander decks that share physical cards. The app saves a whole set at a time
// (the newest copy wins), so the decks, pins and marks live in boxes inside the row.
export const prismSets = pgTable('prism_sets', {
  id: id(),
  owner: ownerColumn(),
  // Made on the device when the set is created
  clientId: text('client_id').notNull(),
  name: text('name').notNull(),
  corner: integer('corner').notNull().default(0),
  decks: jsonb('decks').notNull().default(sql`'[]'::jsonb`),
  pins: jsonb('pins').notNull().default(sql`'[]'::jsonb`),
  painted: jsonb('painted').notNull().default(sql`'{}'::jsonb`),
  scrape: jsonb('scrape').notNull().default(sql`'{}'::jsonb`),
  names: jsonb('names').notNull().default(sql`'{}'::jsonb`),
  // Time in milliseconds; the newer copy wins
  editedAt: bigint('edited_at', { mode: 'number' }).notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('prism_sets_owner_client_unique').on(t.owner, t.clientId),
  check('prism_sets_name_length', sql`char_length(${t.name}) between 1 and 60`),
  check('prism_sets_corner', sql`${t.corner} between 0 and 3`),
  check('prism_sets_client_id_length', sql`char_length(${t.clientId}) between 1 and 80`),
  check('prism_sets_edited_at', sql`${t.editedAt} >= 0`),
]);

/* ---------------------------------------------------------------------
   SAVED SCRYFALL ANSWERS (shared by everyone, no owner)
   --------------------------------------------------------------------- */

export const scryfallCache = pgTable('scryfall_cache', {
  id: id(),
  // What was asked, and what kind of answer it is (card, prints, rulings...)
  key: text('key').notNull(),
  kind: text('kind').notNull(),
  data: jsonb('data').notNull(),
  fetchedAt: when('fetched_at').notNull(),
  // The answer is old after expiresAt, and removed after deleteAt
  expiresAt: when('expires_at').notNull(),
  deleteAt: when('delete_at').notNull(),
}, (t) => [
  uniqueIndex('scryfall_cache_key_unique').on(t.key),
  index('scryfall_cache_delete').on(t.deleteAt),
]);

/* ---------------------------------------------------------------------
   SCANNER TRAINING PHOTOS (the record of each photo; the picture itself is a file in Cloudflare R2)
   Trainers' scanners send the photos they were unsure about (see routes/training.js). The picture is kept as
   a file called "<id>.jpg" in the training bucket; this row says what the scanner said, what the right card
   turned out to be, and why the photo was kept. When an account is deleted the photos are KEPT (the owner
   column just becomes empty): they are training material, and a photo holds no name, email or account id.
   --------------------------------------------------------------------- */

export const trainingPhotos = pgTable('training_photos', {
  id: id(),
  // Who sent it. Empty once that account has been deleted.
  owner: text('owner').references(() => users.id, { onDelete: 'set null' }),
  // The scanner's own id for the scan (a scan sent again replaces its older photo)
  scanId: text('scan_id').notNull(),
  // Why it was kept: unsure, unread, changed or wrong
  reason: text('reason').notNull(),
  status: text('status').notNull().default(''),
  // What the scanner said, and what the card turned out to be (small boxes of text), and the words it read
  said: jsonb('said'),
  final: jsonb('final'),
  reading: jsonb('reading').notNull().default(sql`'{}'::jsonb`),
  // Where the card was in the photo (shares of its width and height) and how long each step took
  card: jsonb('card'),
  timings: jsonb('timings').notNull().default(sql`'{}'::jsonb`),
  width: doublePrecision('width'),
  height: doublePrecision('height'),
  takenAt: doublePrecision('taken_at'),
  // The picture's file name in the bucket, and its size in bytes
  objectKey: text('object_key').notNull(),
  bytes: integer('bytes').notNull(),
  savedAt: when('saved_at').notNull().defaultNow(),
}, (t) => [
  index('training_photos_owner').on(t.owner),
  // One photo per scan per account (rows whose account is gone are not compared)
  uniqueIndex('training_photos_scan_unique').on(t.owner, t.scanId).where(sql`${t.owner} is not null`),
  uniqueIndex('training_photos_key_unique').on(t.objectKey),
  check('training_photos_reason', sql`${t.reason} in ('unsure', 'unread', 'changed', 'wrong')`),
  check('training_photos_bytes', sql`${t.bytes} between 1 and 2097152`),
]);

/* ---------------------------------------------------------------------
   HEALTH NUMBERS (what the admin Health page adds up; see utils/requestStats.js)
   Counts only: nothing here says WHO asked for anything, and no request's contents are kept.
   Rows older than 30 days are deleted.
   --------------------------------------------------------------------- */

// One row per route per hour: how many requests it had, how many failed (answers of 500 or more), the
// total time they took (for the average), and how many fell into each speed bucket (the Health page
// reads the "speed (p95)" from these).
export const requestStats = pgTable('request_stats', {
  // The start of the hour this row counts
  hour: when('hour').notNull(),
  // The route's safe pattern, like "POST /binders" (never the real address)
  route: text('route').notNull(),
  requests: integer('requests').notNull().default(0),
  errors: integer('errors').notNull().default(0),
  totalMs: bigint('total_ms', { mode: 'number' }).notNull().default(0),
  // How many requests took less than 25, 50, 100, 200, 400, 800 and 1600 milliseconds, and how many took longer
  speedUnder25: integer('speed_under_25').notNull().default(0),
  speedUnder50: integer('speed_under_50').notNull().default(0),
  speedUnder100: integer('speed_under_100').notNull().default(0),
  speedUnder200: integer('speed_under_200').notNull().default(0),
  speedUnder400: integer('speed_under_400').notNull().default(0),
  speedUnder800: integer('speed_under_800').notNull().default(0),
  speedUnder1600: integer('speed_under_1600').notNull().default(0),
  speedSlower: integer('speed_slower').notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.hour, t.route] }),
]);

// The latest failed requests, for the Health page's "Recent errors" list: when, which route, and the error's
// message (cleaned by the log first: no emails, no values). Only the newest 200 are kept.
export const recentErrors = pgTable('recent_errors', {
  id: id(),
  at: when('at').notNull().defaultNow(),
  route: text('route').notNull(),
  message: text('message').notNull(),
}, (t) => [
  index('recent_errors_at').on(t.at),
]);

/* ---------------------------------------------------------------------
   SEARCHING THE HELP BY MEANING (the "vector store")
   The Help's words are cut into chunks (server/data/help-chunks.json) and
   each chunk is turned into a list of 384 numbers that stands for what it
   means. A question is turned into numbers the same way, and the database
   finds the chunks whose numbers are closest. That needs the database
   add-on "pgvector" (switched on in the 0005 migration).
   --------------------------------------------------------------------- */

// The searchable copy of the Help: one row per chunk of text
export const helpChunks = pgTable('help_chunks', {
  // Which piece of Help this is, like "my-binders-new#1" (section, then part number)
  id: text('id').primaryKey(),
  // The topic (so PRISM and Admin text can be kept from people without those rights) and the section to open
  topic: text('topic').notNull(),
  section: text('section').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  // A short code made from the words. If it hasn't changed, the chunk isn't sent to the AI again.
  fingerprint: text('fingerprint').notNull(),
  // The 384 numbers from the AI model
  embedding: vector('embedding', { dimensions: 384 }).notNull(),
  updatedAt: when('updated_at').notNull().defaultNow(),
});

// One row that remembers when the daily check last ran, so it runs once a day even if the server restarts
export const helpSearchState = pgTable('help_search_state', {
  id: text('id').primaryKey(),
  checkedAt: when('checked_at').notNull(),
});
