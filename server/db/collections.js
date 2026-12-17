/* =====================================================================
   BINDERS, LISTS, DECKS AND THEIR CARDS IN POSTGRES
   The one place that reads and writes them. Binders, lists and decks work
   the same way (a named container that holds cards, belonging to one
   account), so these functions take the KIND ("binder", "list" or "deck")
   and do the right thing for it. The routes (routes/binders.js, lists.js,
   decks.js) call these instead of talking to the database themselves.
   Rules that hold everywhere here:
   - Every search is filtered by the owner, so someone else's item looks
     exactly like one that doesn't exist (the routes answer "Not found").
   - A card is never shared between a binder, a list and a deck: each kind
     has its own table, and nothing links a deck's card to a binder's.
   - Deleting a container deletes its own cards (the database does it).
   - What goes back to the app is written by hand (containerJson and
     cardJson below), so it is exactly what the app has always received:
     "_id" for the id, and no field that is empty.
   ===================================================================== */

import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { db } from './client.js';
import {
  binderCards, binders, deckCards, decks, listCards, lists,
} from './schema.js';

// How many cards to write in one statement (kept well under Postgres's limit on values per statement)
const BATCH = 1000;

// What each kind is made of: its table, its cards' table, the cards' link back to it, and the order cards come in
const KINDS = {
  binder: { table: binders, cards: binderCards, link: 'binder', order: () => [asc(binderCards.page), asc(binderCards.pocket)] },
  list: { table: lists, cards: listCards, link: 'list', order: () => [asc(listCards.position)] },
  deck: { table: decks, cards: deckCards, link: 'deck', order: () => [asc(deckCards.position)] },
};

// An id made here (or by MongoDB before) is 24 letters and digits. Anything else can't be one of ours.
const ID_SHAPE = /^[0-9a-f]{24}$/;

// The error for an id that can't be real ("Invalid ID format": see middleware/errorHandler.js)
export class InvalidId extends Error {
  constructor() {
    super('Invalid ID format');
    this.name = 'InvalidId';
  }
}

const checkId = (id) => {
  if (typeof id !== 'string' || !ID_SHAPE.test(id)) throw new InvalidId();
};

/* ---------------------------------------------------------------------
   WHAT GOES BACK TO THE APP
   --------------------------------------------------------------------- */

// A binder, list or deck as the app has always received it
export function containerJson(kind, row) {
  const out = { _id: row.id, owner: row.owner };
  if (kind === 'binder') {
    Object.assign(out, { name: row.name, nameLayout: row.nameLayout, color: row.color, cover: row.cover, pages: row.pages, pageLayout: row.pageLayout });
  } else if (kind === 'deck') {
    out.name = row.name;
    out.format = row.format;
    if (row.bracket !== null) out.bracket = row.bracket;
  } else {
    Object.assign(out, { name: row.name, nameLayout: row.nameLayout, color: row.color, cover: row.cover });
  }
  out.createdAt = row.createdAt;
  out.updatedAt = row.updatedAt;
  return out;
}

// A card as the app has always received it: no id, owner, link or bookkeeping, and no empty optional field
export function cardJson(kind, row) {
  const out = {};
  if (kind === 'binder') Object.assign(out, { page: row.page, pocket: row.pocket });
  if (kind !== 'binder') Object.assign(out, { manaCost: row.manaCost, typeLine: row.typeLine });
  if (kind === 'deck') {
    if (row.zone !== null) out.zone = row.zone;
    if (row.slot !== null) out.slot = row.slot;
  }
  Object.assign(out, {
    name: row.name, set: row.set, number: row.number, face: row.face, image: row.image, lang: row.lang, count: row.count, foil: row.foil,
  });
  if (row.added !== null) out.added = row.added;
  if (row.extra !== null) out.extra = row.extra;
  return out;
}

/* ---------------------------------------------------------------------
   THE CONTAINERS (binders, lists, decks)
   --------------------------------------------------------------------- */

// How many an account has of this kind
export async function countContainers(kind, owner, tx = db()) {
  const { table } = KINDS[kind];
  const [row] = await tx.select({ n: count() }).from(table).where(eq(table.owner, owner));
  return row.n;
}

// One page of an account's containers (oldest first), with how many cards each has: { rows, total, counts: Map }
export async function listContainers(kind, owner, { skip, limit }) {
  const { table, cards, link } = KINDS[kind];
  const [rows, total] = await Promise.all([
    db().select().from(table).where(eq(table.owner, owner)).orderBy(asc(table.createdAt), asc(table.id)).offset(skip).limit(limit),
    countContainers(kind, owner),
  ]);
  const counts = new Map();
  if (rows.length > 0) {
    const found = await db().select({ id: cards[link], n: count() }).from(cards)
      .where(inArray(cards[link], rows.map((row) => row.id))).groupBy(cards[link]);
    for (const one of found) counts.set(one.id, one.n);
  }
  return { rows, total, counts };
}

// One container of this account, or null (someone else's looks exactly like one that doesn't exist)
export async function getContainer(kind, owner, id, tx = db()) {
  checkId(id);
  const { table } = KINDS[kind];
  const [row] = await tx.select().from(table).where(and(eq(table.id, id), eq(table.owner, owner))).limit(1);
  return row ?? null;
}

// Make one. The owner is always the one given here, never anything from the request.
export async function createContainer(kind, owner, values, tx = db()) {
  const { table } = KINDS[kind];
  const [row] = await tx.insert(table).values({ ...values, owner }).returning();
  return row;
}

// Change the fields sent (and note the time). Gives the changed row, or null when there is no such one.
export async function updateContainer(kind, owner, id, values) {
  checkId(id);
  const { table } = KINDS[kind];
  const [row] = await db().update(table).set({ ...values, updatedAt: new Date() })
    .where(and(eq(table.id, id), eq(table.owner, owner))).returning();
  return row ?? null;
}

// Delete one (its cards go with it). Gives true when it existed.
export async function deleteContainer(kind, owner, id) {
  checkId(id);
  const { table } = KINDS[kind];
  const gone = await db().delete(table).where(and(eq(table.id, id), eq(table.owner, owner))).returning({ id: table.id });
  return gone.length > 0;
}

/* ---------------------------------------------------------------------
   THE CARDS
   --------------------------------------------------------------------- */

// A container's cards in their order (a binder: its page then pocket numbers; a list or deck: the order saved)
// ("tx" is the transaction to read from inside of, when there is one)
export async function getCards(kind, containerId, tx = db()) {
  const { cards, link, order } = KINDS[kind];
  return tx.select().from(cards).where(eq(cards[link], containerId)).orderBy(...order());
}

// Every card of one kind that this account has, each with the name of the binder, list or deck it is in
// (used by the chat door's search; only this account's rows are ever read)
export async function cardsWithPlace(kind, owner) {
  const { table, cards, link } = KINDS[kind];
  const rows = await db().select({ card: cards, place: table.name }).from(cards)
    .innerJoin(table, eq(cards[link], table.id)).where(eq(table.owner, owner));
  return rows.map((row) => ({ ...row.card, kind, place: row.place }));
}

// How many cards a container has
export async function countCards(kind, containerId, tx = db()) {
  const { cards, link } = KINDS[kind];
  const [row] = await tx.select({ n: count() }).from(cards).where(eq(cards[link], containerId));
  return row.n;
}

// Put cards into a container (inside the given transaction when there is one). Each card is { ...fields }.
export async function insertCards(kind, owner, containerId, list, tx = db()) {
  const { cards, link } = KINDS[kind];
  for (let start = 0; start < list.length; start += BATCH) {
    const slice = list.slice(start, start + BATCH).map((card) => ({ ...card, owner, [link]: containerId }));
    await tx.insert(cards).values(slice);
  }
}

// Take out all of a container's cards (inside the given transaction when there is one)
export async function deleteCards(kind, containerId, tx = db()) {
  const { cards, link } = KINDS[kind];
  await tx.delete(cards).where(eq(cards[link], containerId));
}

// Note the time on the container itself, so other devices can tell its cards changed
export async function touchContainer(kind, containerId, tx = db()) {
  const { table } = KINDS[kind];
  await tx.update(table).set({ updatedAt: new Date() }).where(eq(table.id, containerId));
}

// Change a deck's power bracket (1 to 5, or null for "not rated") inside a transaction, noting the time
// (used when a chat assistant changes it, or when one of its changes is undone)
export async function setDeckBracket(deckId, bracket, tx = db()) {
  await tx.update(decks).set({ bracket, updatedAt: new Date() }).where(eq(decks.id, deckId));
}

// Is this account's own card table row count (for the limits): how many cards it has of one kind
export async function countOwnerCards(kind, owner, tx = db()) {
  const { cards } = KINDS[kind];
  const [row] = await tx.select({ n: count() }).from(cards).where(eq(cards.owner, owner));
  return row.n;
}

// How many cards, and how much room they take, an account has in one kind's cards table. The room is each
// card written out as text (about 500 bytes for a real card): Postgres squeezes repeated text when it stores it,
// but the limit is about how much a card CARRIES, so the squeeze is not counted.
export async function measureOwnerCards(kind, owner, tx = db()) {
  const { cards } = KINDS[kind];
  const found = await tx.execute(sql`select count(*)::int as cards, coalesce(sum(octet_length(to_jsonb(c)::text)), 0)::bigint as bytes from ${cards} c where c.owner = ${owner}`);
  return { cards: found.rows[0].cards, bytes: Number(found.rows[0].bytes) };
}
