/* =====================================================================
   COPY EVERYTHING FROM MONGODB INTO POSTGRES (a one-time move)
   Reads the real MongoDB (it never changes or deletes anything there) and
   writes accounts, binders, cards, lists, decks, PRISM sets, settings and
   logins into Postgres. The work itself is in utils/copyToPostgres.js.
   It prints counts, table names, short ids and reasons only: never an
   address, an email, a name or a password.
   Run it from the server folder. Practice first, writing nothing:
     node scripts/copy-mongo-to-postgres.mjs --dry-run
   Then really copy into the TEST Postgres database (the default target),
   emptying it first:
     node scripts/copy-mongo-to-postgres.mjs --yes --replace
   The REAL Postgres database is only touched with --target real (and --yes).
   It refuses if the tables already have accounts, unless --replace is given:
     node scripts/copy-mongo-to-postgres.mjs --target real --yes
   ===================================================================== */

import 'dotenv/config';
import mongoose from 'mongoose';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema.js';
import { copyAll } from '../utils/copyToPostgres.js';

// Read the choices typed after the command
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const yes = args.includes('--yes');
const replace = args.includes('--replace');
const targetAt = args.indexOf('--target');
const target = targetAt >= 0 ? args[targetAt + 1] : 'test';

// A short message and a stop (the message never contains a secret)
function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!['test', 'real'].includes(target)) stop('--target must be test or real');
if (!dryRun && !yes) stop('Nothing done. This writes to Postgres; run again with --yes to go ahead (or --dry-run to practise without writing).');
if (!process.env.MONGODB_URI) stop('MONGODB_URI is missing from server/.env');

// Which Postgres address, and the name of its computer (never the password)
const address = target === 'real' ? process.env.DATABASE_URL_UNPOOLED : process.env.TEST_DATABASE_URL;
if (!dryRun && !address) stop(`${target === 'real' ? 'DATABASE_URL_UNPOOLED' : 'TEST_DATABASE_URL'} is missing from server/.env`);
const hostOf = (text) => { try { return new URL(text).hostname.replace('-pooler', ''); } catch { return ''; } };
if (!dryRun && target === 'test' && hostOf(address) === hostOf(process.env.DATABASE_URL_UNPOOLED)) stop('TEST_DATABASE_URL is the same database as the real one. Stopping.');

console.log(dryRun ? 'PRACTICE RUN: nothing will be written.' : `Writing into the ${target.toUpperCase()} Postgres database (${hostOf(address)}).`);

await mongoose.connect(process.env.MONGODB_URI);
console.log(`Reading MongoDB database "${mongoose.connection.name}" (read only).`);
const pool = dryRun ? null : new pg.Pool({ connectionString: address.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full'), max: 3 });
const pgDb = pool ? drizzle(pool, { schema }) : null;

let report;
try {
  report = await copyAll({ mongo: mongoose.connection.db, pg: pgDb, dryRun, replace });
} catch (err) {
  console.error('Copy stopped:', err.message);
  process.exitCode = 1;
}

if (report) {
  console.log('\nTable            read  copied  expired  left out');
  for (const [name, t] of Object.entries(report.tables)) {
    console.log(`${name.padEnd(16)} ${String(t.read).padStart(5)} ${String(t.copied).padStart(7)} ${String(t.expired).padStart(8)} ${String(t.skipped).padStart(9)}`);
  }
  if (report.skipped.length > 0) {
    console.log(`\nLeft out (${report.skipped.length}${report.skipped.length >= 500 ? '+' : ''}), first 30:`);
    for (const s of report.skipped.slice(0, 30)) console.log(`  ${s.table} …${s.id}: ${s.reason}`);
  }
  if (report.verification) {
    const v = report.verification;
    console.log(`\nFinal check across ${v.accounts} accounts: ${v.mismatches.length === 0 ? 'every count matches' : `${v.mismatches.length} DIFFERENCES`}`);
    console.log(`  copies in binders: MongoDB ${v.totals.mongo.binderCopies}, Postgres ${v.totals.postgres.binderCopies}`);
    console.log(`  copies in lists:   MongoDB ${v.totals.mongo.listCopies}, Postgres ${v.totals.postgres.listCopies}`);
    console.log(`  copies in decks:   MongoDB ${v.totals.mongo.deckCopies}, Postgres ${v.totals.postgres.deckCopies}`);
    for (const m of v.mismatches.slice(0, 30)) console.log(`  account …${m.account} ${m.kind}: MongoDB ${m.mongo.rows} rows/${m.mongo.copies} copies, Postgres ${m.postgres.rows}/${m.postgres.copies}`);
  }
  console.log(report.dryRun ? '\nPractice run finished.' : report.ok ? '\nDONE: everything copied and the check matches.' : '\nFINISHED WITH DIFFERENCES: see above.');
}

await mongoose.disconnect();
if (pool) await pool.end();
