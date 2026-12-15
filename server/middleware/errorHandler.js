/* =====================================================================
   ERROR HANDLING
   Two pieces. handleDbError turns a database error into a short, safe
   answer (every route's catch block calls it, so the rules live in one
   place). errorHandler is the safety net at the very end for anything
   a route didn't catch, such as broken JSON in the request.
   Neither ever sends the raw error, a file path or a stack trace.
   ===================================================================== */

import { ruleViolation, uniqueViolation } from '../db/errors.js';
import { log } from '../utils/log.js';
import { routeLabel } from './requestLog.js';
import { recordError } from '../utils/requestStats.js';

// Turn a database error into a safe answer for the caller
export function handleDbError(err, res) {
  // The data broke one of the model's own rules: its messages are safe to show
  if (err?.name === 'ValidationError') {
    const messages = Object.values(err.errors ?? {}).map((e) => e.message);
    return res.status(400).json({ error: messages.join('. ') || 'Invalid data' });
  }
  // An id that can't be a real one (see db/collections.js)
  if (err?.name === 'InvalidId') return res.status(400).json({ error: 'Invalid ID format' });
  // A value of the wrong kind (like an id that isn't a real id)
  if (err?.name === 'CastError') {
    const isId = err.path === '_id' || err.kind === 'ObjectId';
    return res.status(400).json({ error: isId ? 'Invalid ID format' : `Invalid value for ${err.path}` });
  }
  // A "must be unique" rule was broken (like a taken email)
  if (err?.code === 11000 || uniqueViolation(err) !== null) {
    return res.status(409).json({ error: 'That value is already in use' });
  }
  // The database refused a value (too long, out of range, a link to something that isn't there...)
  if (ruleViolation(err)) {
    return res.status(400).json({ error: 'Invalid data' });
  }
  // Anything else: tell the caller nothing, and write the log only the route (its safe pattern) and the message
  // (never the whole error or request: they could hold a secret). res.req is Express's link back to the request.
  const route = routeLabel(res.req);
  log.error('request_failed', { route, message: err?.message ?? String(err) });
  // ...and a short cleaned note for the Health page's "Recent errors" list
  recordError({ route, message: err?.message ?? String(err) });
  // Tell the request log this one already has a note, so it doesn't add a second
  if (res.locals) res.locals.errorNoted = true;
  return res.status(500).json({ error: 'Something went wrong' });
}

// The last stop for errors no route caught (must keep exactly 4 parameters)
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err?.type === 'encoding.unsupported' || err?.type === 'charset.unsupported') {
    return res.status(415).json({ error: 'Unsupported content type or encoding' });
  }
  if (typeof err?.code === 'string' && err.code.startsWith('Z_')) {
    return res.status(400).json({ error: 'Bad request' });
  }
  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({ error: 'Bad request' });
  }
  return handleDbError(err, res);
}
