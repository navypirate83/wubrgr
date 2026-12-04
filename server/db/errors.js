/* =====================================================================
   READING DATABASE ERRORS
   Postgres reports a broken rule with a code and the name of the rule.
   The library that talks to it (Drizzle) wraps that error inside its own,
   so these helpers look inside to find the original.
   ===================================================================== */

// The original Postgres error inside whatever was thrown (or the error itself)
export function pgError(err) {
  return err?.cause?.code ? err.cause : err;
}

// "Something must be unique" was broken: gives the name of the rule (like "users_email_unique"), or null
export function uniqueViolation(err) {
  const original = pgError(err);
  return original?.code === '23505' ? String(original.constraint ?? '') : null;
}

// A rule about a value was broken (a check, a missing link or a missing value): true or false
export function ruleViolation(err) {
  const code = pgError(err)?.code;
  // (22P05: text with a character Postgres can't keep inside a JSON value, like a null character)
  return code === '23514' || code === '23503' || code === '23502' || code === '22P02' || code === '22001' || code === '22P05';
}
