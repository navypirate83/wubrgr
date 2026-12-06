/* =====================================================================
   THE CONNECTION TO POSTGRES
   Everything that reads or saves data goes through "db" from this file.
   - connectPg() opens a small "pool" of connections (a few ready-to-use
     lines to the database, shared by all requests) and checks that the
     database answers, saying clearly whether it worked. The address is
     never printed.
   - In tests the address is TEST_DATABASE_URL (a separate Neon branch);
     in the real server it is DATABASE_URL. See tests/helpers/pg.js for the
     lock that stops tests from ever touching real data.
   - closePg() closes the connections (tests do this when they finish).
   The pool is set up so Neon can fall asleep when nobody is using the app:
   idle connections are closed after 30 seconds, and a connection dropped
   while idle is simply replaced instead of crashing the server.
   ===================================================================== */

import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';
import { log } from '../utils/log.js';

// The address the server uses: the test one while testing, otherwise the real one
export function databaseAddress() {
  const address = process.env.NODE_ENV === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  return address ?? '';
}

// The same address, asking for the strict (fully checked) secure connection. Neon's certificates are
// real ones, so the strictest check works, and it keeps the library from warning about a future change.
function strictAddress(address) {
  return address.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full');
}

let pool = null;
let database = null;

// The shared door to the database: db.select(), db.insert(), db.transaction()...
// (It exists once connectPg() has run.)
export function db() {
  if (!database) throw new Error('The database is not connected yet (connectPg() has not run)');
  return database;
}

// Open the connections and check they work. Returns true, or throws with a plain reason
// (the address itself is never part of the message).
export async function connectPg() {
  if (pool) return true;
  const address = databaseAddress();
  if (!address) {
    throw new Error(process.env.NODE_ENV === 'test'
      ? 'TEST_DATABASE_URL is missing from server/.env'
      : 'DATABASE_URL is missing (server/.env, or Render\'s settings)');
  }
  const made = new pg.Pool({
    connectionString: strictAddress(address),
    // A handful of connections is plenty for one small server
    max: 5,
    // Give idle connections back after 30 seconds, so Neon can sleep
    idleTimeoutMillis: 30_000,
    // A sleeping Neon database takes a few seconds to wake
    connectionTimeoutMillis: 20_000,
  });
  // A connection that drops while idle (Neon going to sleep) is replaced next time: log it, don't crash
  made.on('error', (err) => log.warn('db_idle_connection_ended', { message: err.message }));
  try {
    await made.query('select 1');
  } catch (err) {
    await made.end().catch(() => {});
    throw new Error(`Could not connect to Postgres: ${String(err.message).split(address).join('[address hidden]')}`);
  }
  pool = made;
  database = drizzle(made, { schema });
  return true;
}

// The same as connectPg(), for the real server: prints the result, and stops the server if it failed
export async function connectPgOrExit() {
  try {
    await connectPg();
    log.info('db_connected', {});
  } catch (err) {
    log.error('db_connect_failed', { message: err.message });
    process.exit(1);
  }
}

// Close every connection (tests call this at the end so the program can finish)
export async function closePg() {
  const closing = pool;
  pool = null;
  database = null;
  if (closing) await closing.end();
}

// The raw pool, for the few things that need plain SQL (like emptying tables in tests)
export function rawPool() {
  if (!pool) throw new Error('The database is not connected yet (connectPg() has not run)');
  return pool;
}
