/* =====================================================================
   WHEN SOMETHING CRASHES THAT NOTHING CAUGHT
   Normally every error is caught by a route or by the safety net in
   middleware/errorHandler.js. Rarely, one slips through (a mistake
   in a background job, say). Node's own reaction is to print a long raw
   report that is not JSON and is not cleaned of secrets. This writes ONE
   cleaned line ("server_crashed", with the error's name and message only)
   and then stops the server. Stopping is deliberate: after a surprise
   like this the server's state can't be trusted, and Render starts a
   fresh copy by itself.
   ===================================================================== */

import { log } from './log.js';

// Start listening for the two kinds of uncaught crash.
// "exit" is what to call to stop the server (tests pass a pretend one so they don't really stop).
export function installCrashLog(exit = (code) => process.exit(code)) {
  const onCrash = (kind) => (err) => {
    log.error('server_crashed', { kind, err: err instanceof Error ? err : { name: 'NotAnError', message: String(err) } });
    exit(1);
  };
  process.on('uncaughtException', onCrash('uncaught_exception'));
  process.on('unhandledRejection', onCrash('unhandled_rejection'));
}
