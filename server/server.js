/* =====================================================================
   STARTING THE SERVER
   First makes sure the signing secret (JWT_SECRET) is safe to use, and
   refuses to start if it is missing, short or a placeholder (see
   utils/secretCheck.js). Next it says which shop it is in ("dev" on my
   computer, "prod" on Render) and refuses to run as "dev" against the live
   database (see utils/appWorld.js). Then it connects to the database and
   starts listening for requests. It also keeps the searchable copy of the
   Help up to date (once a day, at midnight UTC).
   Run it with: npm start
   ===================================================================== */

import app, { config } from './app.js';
import { connectPgOrExit } from './db/client.js';
import { requireGoodSecret } from './utils/secretCheck.js';
import { requireSafeWorld } from './utils/appWorld.js';
import { log } from './utils/log.js';
import { installCrashLog } from './utils/crashLog.js';
import { flush, startStatsTimer } from './utils/requestStats.js';
import { startHelpIndex } from './utils/helpIndex.js';
import { localCombos } from './utils/localCombos.js';
import { warmUpRules, closeRules } from './utils/rulesOracle.js';

// If anything ever crashes that nothing caught, write one cleaned log line and stop (Render restarts the server)
installCrashLog();

// (app.js above has already read the settings from .env, so the secret is there to check)
requireGoodSecret();

// Say which shop this is ("dev" or "prod") and refuse to run as "dev" against the live database
requireSafeWorld();

// The database (PostgreSQL). (MongoDB is no longer used by the server: the scanner files are in file storage.)
await connectPgOrExit();
// (The Scryfall notebook is tidied only right after an answer is saved, never on a clock, so the database can sleep
// when nobody is using the app: see utils/scryfallCache.js)

// Save the Health page's numbers once a minute, and one last time when Render stops this copy of the server
// (it does that at every update), so a restart doesn't lose the last minute
startStatsTimer();
process.on('SIGTERM', async () => {
  await flush();
  await closeRules();
  process.exit(0);
});

// Keep the searchable copy of the Help up to date: checked once a day at midnight UTC (see utils/helpIndex.js)
startHelpIndex();

// Download the daily list of two-card combos (made by the publish job on GitHub), now and every 6 hours.
// The chat door's combo tool and, if COMBO_SOURCE says so, the app's combo check use it (see utils/localCombos.js).
localCombos.start();

// Start the outside Magic rules helper in the background, so the first rules question doesn't have to wait for it
// (the Help screen's "Search the Magic rules" switch; set RULES_SEARCH=off to leave it out)
warmUpRules();

app.listen(config.port, () => {
  log.info('server_listening', { port: config.port });
});
