/* =====================================================================
   SCANNER TRAINING PHOTOS: THE RECORDS IN POSTGRES
   One row per photo says who sent it, why it was kept, what the scanner
   said and what the card turned out to be. The picture itself is a file in
   Cloudflare R2 (see utils/r2.js); each row holds the file's name
   (objectKey). Every function that looks photos up takes the owner, so one
   person can never reach another's photos.
   ===================================================================== */

import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from './client.js';
import { trainingPhotos } from './schema.js';

// The rows of one scan's photo(s) for this person (normally none or one)
export async function photosForScan(owner, scanId) {
  return db().select().from(trainingPhotos).where(and(eq(trainingPhotos.owner, owner), eq(trainingPhotos.scanId, scanId)));
}

// How many photos this person has saved
export async function countPhotos(owner) {
  const [row] = await db().select({ n: count() }).from(trainingPhotos).where(eq(trainingPhotos.owner, owner));
  return row.n;
}

// Save a scan's photo record. A scan sent again REPLACES the older record(s) of the same scan, in one all-or-nothing step
// (so there is never a moment with two, or none). Gives { row: the new row, replaced: the rows it replaced }.
export async function replaceScanPhoto(values) {
  return db().transaction(async (tx) => {
    const replaced = values.owner
      ? await tx.delete(trainingPhotos).where(and(eq(trainingPhotos.owner, values.owner), eq(trainingPhotos.scanId, values.scanId))).returning()
      : [];
    const [row] = await tx.insert(trainingPhotos).values(values).returning();
    return { row, replaced };
  });
}

// Remove rows by id
export async function removePhotoRows(ids) {
  if (ids.length === 0) return;
  await db().delete(trainingPhotos).where(inArray(trainingPhotos.id, ids));
}

// The person's own photos, newest first
export async function listPhotos(owner, limit) {
  return db().select().from(trainingPhotos).where(eq(trainingPhotos.owner, owner)).orderBy(desc(trainingPhotos.savedAt)).limit(limit);
}

// One of the person's own photos, or null
export async function findPhoto(owner, id) {
  const [row] = await db().select().from(trainingPhotos).where(and(eq(trainingPhotos.id, id), eq(trainingPhotos.owner, owner))).limit(1);
  return row ?? null;
}
