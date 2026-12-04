/* =====================================================================
   TEST DATABASE HELPERS
   Tests NEVER touch the real data.
   - Almost everything lives in Postgres: connectTestDb / clearTestDb /
     disconnectTestDb use the separate "test" database (see pg.js, which
     has the safety lock).
   - Only the scanner's photo and AI files are still in MongoDB (until they
     move to file storage). The tests for those also call connectTestMongo
     / clearTestMongo / disconnectTestMongo, which use a separate Mongo
     database whose name ends in "test"; a safety lock refuses to run (or
     to empty anything) on any other. Only our own "wubrgr_" collections are
     ever emptied.
   ===================================================================== */

import mongoose from 'mongoose';
import { clearTestPg, connectTestPg, disconnectTestPg } from './pg.js';

export const connectTestDb = connectTestPg;
export const clearTestDb = clearTestPg;
export const disconnectTestDb = disconnectTestPg;

// The safety lock: stop unless we're connected to a "...test" MongoDB database
function assertTestMongo() {
  const name = mongoose.connection.name;
  if (typeof name !== 'string' || !name.endsWith('test')) {
    throw new Error(`Refusing to run tests on the database "${name}": its name must end with "test"`);
  }
}

export async function connectTestMongo() {
  const uri = process.env.MONGODB_TEST_URI || process.env.MONGODB_URI;
  await mongoose.connect(uri, { dbName: process.env.TEST_DB_NAME || 'wubgr-test' });
  assertTestMongo();
}

// Empty ONLY our "wubrgr_" collections (keeps their indexes)
export async function clearTestMongo() {
  assertTestMongo();
  const collections = await mongoose.connection.db.listCollections().toArray();
  for (const { name } of collections) {
    if (name.startsWith('wubrgr_')) await mongoose.connection.db.collection(name).deleteMany({});
  }
}

export async function disconnectTestMongo() {
  await mongoose.disconnect();
}
