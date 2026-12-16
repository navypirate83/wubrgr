/* =====================================================================
   TEST DATABASE HELPERS
   Tests NEVER touch the real data. Everything lives in Postgres:
   connectTestDb / clearTestDb / disconnectTestDb use the separate "test"
   database (see pg.js, which has the safety lock).
   ===================================================================== */

import { clearTestPg, connectTestPg, disconnectTestPg } from './pg.js';

export const connectTestDb = connectTestPg;
export const clearTestDb = clearTestPg;
export const disconnectTestDb = disconnectTestPg;
