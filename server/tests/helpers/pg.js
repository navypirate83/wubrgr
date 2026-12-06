/* =====================================================================
   POSTGRES TEST HELPERS
   Tests NEVER touch the real data. They use TEST_DATABASE_URL (a separate
   Neon branch called "test"), and a safety lock refuses to connect, or to
   empty anything, if that address is missing or is the same server as the
   real database (DATABASE_URL). Only the tables in the "public" area are
   emptied.
   ===================================================================== */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { closePg, connectPg, db, rawPool } from '../../db/client.js';

// The computer name inside a database address (never the password)
function hostOf(address) {
  try { return new URL(address ?? '').hostname; } catch { return ''; }
}

// The safety lock: the test address must exist and must not be one of the real ones
function assertTestAddress() {
  const test = hostOf(process.env.TEST_DATABASE_URL);
  if (!test) throw new Error('Refusing to run tests: TEST_DATABASE_URL is missing from server/.env');
  // Neon's pooled address has "-pooler" in the name; compare without it
  const plain = (host) => host.replace('-pooler', '');
  // (the dev branch's addresses are in the list too, and the live address kept on this computer)
  for (const real of [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED, process.env.LIVE_DATABASE_URL_UNPOOLED]) {
    if (real && plain(hostOf(real)) === plain(test)) {
      throw new Error('Refusing to run tests: TEST_DATABASE_URL is the same database as the real one');
    }
  }
}

// Connect to the test database and make sure its tables are up to date (the saved migrations are applied)
export async function connectTestPg() {
  assertTestAddress();
  await connectPg();
  const here = path.dirname(fileURLToPath(import.meta.url));
  await migrate(db(), { migrationsFolder: path.join(here, '../../drizzle') });
}

// Empty every table (the tables stay; only the rows go)
export async function clearTestPg() {
  assertTestAddress();
  const { rows } = await rawPool().query("select tablename from pg_tables where schemaname = 'public'");
  if (rows.length === 0) return;
  const names = rows.map((row) => `"${row.tablename}"`).join(', ');
  await rawPool().query(`truncate table ${names} restart identity cascade`);
}

export async function disconnectTestPg() {
  await closePg();
}
