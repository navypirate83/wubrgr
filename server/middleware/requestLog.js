/* =====================================================================
   THE REQUEST LOG
   Writes a line to the server's log for every request: what was asked
   for, what the answer was, and how long it took. This is how you can
   read traffic, errors and speed from Render's Logs page.
   It replaces "morgan", an add-on that printed plain-text lines with the
   real address (ids and all). These lines are JSON, follow the LOG_LEVEL
   setting, and never hold anything from the request but a safe route name.
   ===================================================================== */

import { log } from '../utils/log.js';
import { record, recordError } from '../utils/requestStats.js';

// A short, SAFE name for the route a request used, like "PUT /binders/:id/cards".
// It shows the route's PATTERN, not the real address, so ids, search words and
// tokens in the address never reach the log. If no route matched (a typo, or a
// bot poking around), it says "(no route)" instead of repeating the address.
export function routeLabel(req) {
  if (!req?.route) return `${req?.method ?? '?'} (no route)`;
  // (a router's own "/" would leave a trailing slash: "/binders/" reads better as "/binders")
  const path = `${req.baseUrl ?? ''}${req.route.path}`.replace(/(.)\/$/, '$1');
  return `${req.method} ${path}`;
}

// Runs on every request. It starts a stopwatch, and once the answer has gone
// out it writes one "request_done" line. "request_start" is only for "debug"
// level (your own computer), so production shows one line per request, not two.
// (The route isn't known yet when a request arrives, so the start line only has the method.)
export function requestLog(req, res, next) {
  const started = process.hrtime.bigint();
  log.debug('request_start', { method: req.method });
  // "finish" fires when the answer has been sent
  res.on('finish', () => {
    const ms = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
    const route = routeLabel(req);
    log.info('request_done', { route, method: req.method, status: res.statusCode, ms });
    // ...and add it to the numbers the admin Health page shows (see utils/requestStats.js)
    record({ route, status: res.statusCode, ms });
    // A failure (500 or higher) a route sent by hand, such as "the outside site could not be reached", never goes
    // through the error handler, so give it a short note here, or the Health page would count it with nothing to read.
    // (The error handler marks the ones it already noted, so none is noted twice.)
    if (res.statusCode >= 500 && !res.locals?.errorNoted) {
      recordError({ route, message: `Answered with status ${res.statusCode}` });
    }
  });
  next();
}
