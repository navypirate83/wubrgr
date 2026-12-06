/* =====================================================================
   THE SERVER'S LOG (what it writes in its diary)
   Every important moment is written as ONE line of JSON, like:
     {"time":"2026-12-05T20:01:02.123Z","level":"info","event":"request_done","details":{"route":"POST /api/binders","status":201,"ms":14}}
   so a person, or a tool, can search it: "request_done" finds every finished
   request, "request_failed" every failed one.
   Use it like this:   log.info('event_name', { some: 'details' });
   The four levels, from chattiest to quietest:
     debug  = detail for building the app (only on my own computer)
     info   = a normal thing happened (a request finished, the server started)
     warn   = something went wrong that the app got past
     error  = something broke
   LOG_LEVEL (in .env or Render's settings) says how much to write: only that
   level and the quieter ones come out. If it is missing or odd, "info" is used.
   "silent" writes nothing at all (the tests use it).
   warn and error go to the error stream, the others to the normal one; Render's
   Logs page shows both.
   SAFETY (the log must never leak a secret): before anything is written, the
   details are cleaned. A detail whose NAME suggests a secret (password, token,
   secret, cookie, email, key, body, address...) is replaced by "[hidden]", and
   inside any text, an email address, a database address, a login token and any
   very long code-like string are blanked out. Errors are written as just a
   name and a message, never the whole error or its stack. Still, the rule for
   whoever calls the log is: pass IDs and numbers, never a password, a token, an
   email or a request's body.
   ===================================================================== */

// The levels, as numbers so they can be compared ("silent" is above all of them)
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

// The level in force right now. It is read every time (not once), so a test can change it.
function threshold() {
  const wanted = String(process.env.LOG_LEVEL ?? '').trim().toLowerCase();
  return LEVELS[wanted] ?? LEVELS.info;
}

// A detail with a name like these is a secret or a person's data: its value is never written
const SECRET_NAME = /(pass|token|secret|auth|cookie|e-?mail|key|body|address|uri|url|credential|session|jwt|hash|signature|code_verifier)/i;

// The most text, list items and nesting one detail may have (a log line is for reading, not storing data)
const MAX_TEXT = 300;
const MAX_ITEMS = 20;
const MAX_DEPTH = 3;

// Blank out the secret-looking parts inside a piece of text
export function cleanText(text) {
  return String(text)
    // When a database call fails, the library writes the VALUES it was using after the word "params:"
    // (a name, a note, anything the person typed). Keep the query, drop the values.
    .replace(/\bparams:[\s\S]*/i, 'params: [hidden]')
    // a database address, with its user and password
    .replace(/\b(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\/\S+/gi, '[address hidden]')
    // a login token (three pieces joined by dots, starting "eyJ")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token hidden]')
    // an email address
    .replace(/[^\s@<>"',;()]+@[^\s@<>"',;()]+\.[^\s@<>"',;()]+/g, '[email hidden]')
    // any other very long code-like string (a key, a token, a hash)
    .replace(/\b[A-Za-z0-9_\-+/=]{40,}\b/g, '[long value hidden]')
    .slice(0, MAX_TEXT);
}

// One value, made safe to write
function cleanValue(value, depth) {
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return cleanText(value);
  // An error: only its name and message, never the whole thing (its stack and extra fields could hold anything)
  if (value instanceof Error) return { name: String(value.name).slice(0, 60), message: cleanText(value.message) };
  if (typeof value === 'bigint') return Number(value);
  if (typeof value !== 'object') return '[not written]';
  if (depth >= MAX_DEPTH) return '[too deep]';
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map((item) => cleanValue(item, depth + 1));
  const out = {};
  for (const [name, inner] of Object.entries(value).slice(0, MAX_ITEMS)) {
    out[name] = SECRET_NAME.test(name) ? '[hidden]' : cleanValue(inner, depth + 1);
  }
  return out;
}

// Write one line (if the level allows it)
function write(level, event, details) {
  if (LEVELS[level] < threshold()) return;
  let line;
  try {
    line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      event: cleanText(event).slice(0, 80),
      details: cleanValue(details ?? {}, 0),
    });
  } catch {
    // (it should never happen, but the log must never crash the server)
    line = JSON.stringify({ time: new Date().toISOString(), level: 'error', event: 'log_failed', details: {} });
  }
  (LEVELS[level] >= LEVELS.warn ? process.stderr : process.stdout).write(`${line}\n`);
}

export const log = {
  debug: (event, details) => write('debug', event, details),
  info: (event, details) => write('info', event, details),
  warn: (event, details) => write('warn', event, details),
  error: (event, details) => write('error', event, details),
};

export default log;
