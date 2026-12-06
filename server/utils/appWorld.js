/* =====================================================================
   WHICH "SHOP" THIS SERVER IS IN
   There are two shops:
     "dev"  = this server running on my own computer, using the dev branch of
              the database (made on purpose so real people's data is never touched)
     "prod" = the live server on Render, using the real database
   APP_ENV (in server/.env, or in Render's settings) says which one. If it is
   missing, or says anything else, the server treats itself as "prod": that is
   the careful choice, because it never switches on the chatty dev behaviour
   by mistake on the live server.
   The live database's address is also kept on my computer only, under the name
   LIVE_DATABASE_URL_UNPOOLED (never in Render). The server uses it for one
   thing: to refuse to start as "dev" if DATABASE_URL is secretly the live one.
   ===================================================================== */

import { log } from './log.js';

// "dev" or "prod" (nothing else)
export function appWorld(env = process.env) {
  return env.APP_ENV === 'dev' ? 'dev' : 'prod';
}

// Which database branch an address points at: the first part of its host name, without
// "-pooler" (a branch's pooled and direct addresses share it). It never returns the password.
export function branchOf(address) {
  try {
    return new URL(address ?? '').hostname.split('.')[0].replace('-pooler', '');
  } catch {
    return '';
  }
}

// The reason the server must not start in this shop, or null when it is fine.
// (Plain words, with no address or password in them.)
export function worldProblem(env = process.env) {
  if (appWorld(env) !== 'dev') return null;
  const live = branchOf(env.LIVE_DATABASE_URL_UNPOOLED);
  if (live && live === branchOf(env.DATABASE_URL)) {
    return 'APP_ENV is "dev" but DATABASE_URL is the live database. Point DATABASE_URL at the dev branch.';
  }
  return null;
}

// Called when the server starts: refuse to run in the wrong shop, then say which shop this is
// ("dev" or "prod" only: nothing secret is printed).
export function requireSafeWorld() {
  const problem = worldProblem();
  if (problem) {
    log.error('startup_refused', { reason: problem });
    process.exit(1);
  }
  log.info('server_world', { world: appWorld() });
}
