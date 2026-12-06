/* =====================================================================
   DRIZZLE'S SETTINGS (the tool that builds and changes the tables)
   - schema:  the file describing every table (db/schema.js)
   - out:     the folder where the saved "migrations" go (drizzle/)
   - the database it builds in: the TEST database by default. To build in
     another one on purpose, start the command with:
       MIGRATE_TARGET=dev    the dev branch (DATABASE_URL_UNPOOLED, in server/.env)
       MIGRATE_TARGET=real   the LIVE database (LIVE_DATABASE_URL_UNPOOLED, kept on
                             this computer only; see docs/postgres-move.md)
     Addresses are read from server/.env.
   ===================================================================== */

import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

// Which database, by the name in MIGRATE_TARGET: the setting that holds its address, and its address
const target = process.env.MIGRATE_TARGET;
const setting = target === 'real' ? 'LIVE_DATABASE_URL_UNPOOLED' : target === 'dev' ? 'DATABASE_URL_UNPOOLED' : 'TEST_DATABASE_URL';
const address = process.env[setting];
if (!address) throw new Error(`${setting} is missing from server/.env`);

export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.js',
  out: './drizzle',
  dbCredentials: { url: address },
});
