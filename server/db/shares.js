/* =====================================================================
   SHARE LINKS IN POSTGRES
   A share link lets anyone who has it LOOK at one binder, list or deck.
   This is the one place that makes them, removes them and reads what they
   show. Two rules matter most:
   - Making, listing and removing are always filtered by the owner, so
     nobody can share or un-share something that isn't theirs.
   - What a visitor is given is written out field by field (sharedCard
     below). Anything not named there never leaves the server: no email, no
     real name, no price paid, no date a card was added, and nothing from a
     deck's Maybe board.
   ===================================================================== */

import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from './client.js';
import { shares, users } from './schema.js';
import { getCards, getContainer } from './collections.js';

// The three kinds that can be shared. Each has its own column in the shares table with the same name.
export const SHARE_KINDS = ['binder', 'list', 'deck'];

// The secret part of a link: 22 random letters, digits, dashes and underscores (impossible to guess)
export const TOKEN_SHAPE = /^[A-Za-z0-9_-]{22}$/;
const newToken = () => randomBytes(16).toString('base64url');

// The card notes a visitor may see. The notes also hold what the card cost when it was added
// ("Purchase price", "Added prices"...), which is private, so this is a list of what IS allowed.
const SHOWN_NOTES = ['Condition', 'Foil', 'Rarity', 'Colors', 'Type', 'Mana value', 'Mana cost', 'Released', 'Set name', 'Printed name', 'Altered', 'Misprint'];

// One card as a visitor sees it
function sharedCard(kind, row) {
  const out = {
    name: row.name, set: row.set, number: row.number, face: row.face, image: row.image, lang: row.lang, count: row.count, foil: row.foil,
  };
  const notes = Object.fromEntries(SHOWN_NOTES.filter((note) => typeof row.extra?.[note] === 'string').map((note) => [note, row.extra[note]]));
  if (Object.keys(notes).length > 0) out.extra = notes;
  if (kind !== 'binder') Object.assign(out, { manaCost: row.manaCost, typeLine: row.typeLine });
  if (kind === 'deck') {
    if (row.zone !== null) out.zone = row.zone;
    if (row.slot !== null) out.slot = row.slot;
  }
  return out;
}

// A share row as its OWNER's app receives it
function shareJson(row) {
  const kind = SHARE_KINDS.find((one) => row[one] !== null);
  // since: when this link was made (the app sorts shared things by it)
  return { kind, itemId: row[kind], token: row.token, since: row.createdAt };
}

// Everything this account is sharing
export async function listShares(owner) {
  const rows = await db().select().from(shares).where(eq(shares.owner, owner));
  return rows.map(shareJson);
}

// Share one thing of this account's. Sharing it again gives the same link back. Null: no such thing.
export async function createShare(owner, kind, itemId) {
  if (!(await getContainer(kind, owner, itemId))) return null;
  // If it is already shared, the database keeps the row it has (also when two requests arrive together)
  await db().insert(shares).values({ owner, token: newToken(), [kind]: itemId }).onConflictDoNothing({ target: shares[kind] });
  const [row] = await db().select().from(shares).where(eq(shares[kind], itemId)).limit(1);
  return shareJson(row);
}

// Stop sharing one thing (its link stops working for good). Fine if it wasn't shared.
export async function deleteShare(owner, kind, itemId) {
  await db().delete(shares).where(and(eq(shares.owner, owner), eq(shares[kind], itemId)));
}

// What a visitor with this link sees, or null when the link isn't (or is no longer) shared
export async function readShared(token) {
  if (!TOKEN_SHAPE.test(token)) return null;
  const [found] = await db().select({ share: shares, username: users.username }).from(shares)
    .innerJoin(users, eq(users.id, shares.owner)).where(eq(shares.token, token)).limit(1);
  if (!found) return null;
  const { kind, itemId } = shareJson(found.share);
  const container = await getContainer(kind, found.share.owner, itemId);
  if (!container) return null;
  // A deck's Maybe board is only the owner's thinking, not part of the deck, so it is dropped HERE: it must never
  // leave the server (hiding it on the visitor's page would not be enough)
  const cards = (await getCards(kind, itemId)).filter((row) => !(kind === 'deck' && row.zone === 'maybe'));
  return {
    kind,
    name: container.name,
    // A username that is still an email address is never given out
    username: found.username.includes('@') ? '' : found.username,
    ...(kind === 'deck' && { format: container.format }),
    updatedAt: container.updatedAt,
    cards: cards.map((row) => sharedCard(kind, row)),
  };
}
