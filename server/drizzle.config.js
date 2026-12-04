/* =====================================================================
   DRIZZLE'S SETTINGS (the tool that builds and changes the tables)
   - schema:  the file describing every table (db/schema.js)
   - out:     the folder where the saved "migrations" go (drizzle/)
   - the database it builds in: the TEST database by default. To build in
     the real one on purpose, start the command with MIGRATE_TARGET=real
     (see docs/postgres-move.md). Addresses are read from server/.env.
   ===================================================================== */

import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const real = process.env.MIGRATE_TARGET === 'real';
const address = real ? process.env.DATABASE_URL_UNPOOLED : process.env.TEST_DATABASE_URL;
if (!address) throw new Error(real ? 'DATABASE_URL_UNPOOLED is missing from server/.env' : 'TEST_DATABASE_URL is missing from server/.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.js',
  out: './drizzle',
  dbCredentials: { url: address },
});
