/* =====================================================================
   THE EXPRESS APP
   Builds the app and exports it, but never opens a port and never
   connects to the database. (server.js does both. Keeping them apart
   lets the automated tests use the app without a real server.)
   The ORDER below matters: each request passes through these steps
   from top to bottom.
   ===================================================================== */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { oneBigSaveAtATime } from './utils/bigSaves.js';
import { loadConfig } from './config/settings.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLog } from './middleware/requestLog.js';
import { requireAuth, requireAdmin, requirePrism, requireAiScan, requireTrainer, optionalAuth } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import bindersRouter from './routes/binders.js';
import listsRouter from './routes/lists.js';
import decksRouter from './routes/decks.js';
import settingsRouter from './routes/settings.js';
import usageRouter from './routes/usage.js';
import helpSearchRouter from './routes/helpSearch.js';
import rulesSearchRouter from './routes/rulesSearch.js';
import answersLeftRouter from './routes/answersLeft.js';
import feedbackRouter from './routes/feedback.js';
import { sharedRouter, sharesRouter } from './routes/shares.js';
import prismRouter from './routes/prism.js';
import adminRouter from './routes/admin.js';
import { serviceReport } from './utils/serviceChecks.js';
import { timingSafeEqual } from 'node:crypto';
import aiFilesRouter from './routes/aiFiles.js';
import trainingRouter from './routes/training.js';
import makeScryfallRouter from './routes/scryfall.js';
import { createImportRouter } from './routes/importDeck.js';
import { createCombosRouter } from './routes/combos.js';
import { spellbook } from './utils/spellbook.js';
import { localCombos } from './utils/localCombos.js';
import { createComboSource } from './utils/comboSource.js';
import { discoveryRouter, oauthRouter } from './routes/oauth.js';
import mcpRouter from './routes/mcp.js';
import gatekeeperRouter from './routes/gatekeeper.js';
import { requireGatekeeperKey } from './middleware/gatekeeperKey.js';
import chatAccessRouter from './routes/chatAccess.js';
import { requireMcpToken } from './middleware/mcpAuth.js';

// Read the settings (also loads the .env file)
export const config = loadConfig();

const app = express();

// Don't announce that we're an Express server
app.disable('x-powered-by');

// WHOSE ADDRESS IS A REQUEST FROM? A request doesn't reach this server straight from the visitor: on
// Render it is passed along by relays ("proxies"), and each one adds the address it got the request from
// to a list. Measured on the live server on 2026-11-21, the path is:
//   visitor -> Cloudflare -> Render's inside relay -> a relay on this machine -> this server
// That is 3 relays, so the visitor's own address is 3 steps back. "trust proxy" tells Express how many
// steps to go back. It used to be 1, which made every visitor look like Render's inside relay: the rate
// limits then counted everybody together (5 sign-in tries a minute shared by all visitors).
// The number must be exact. Too low: visitors share a counter. Too high: a visitor could write a made-up
// address into the list and get a fresh counter every time.
app.set('trust proxy', config.trustProxy);

// A log line per request: route, status and time, never the real address (see middleware/requestLog.js).
// While the tests run the log is silent, so this prints nothing there.
app.use(requestLog);

// Safety headers on every answer
app.use(helmet());

// CORS: which WEBSITES a browser lets read our answers. Only the exact
// addresses in CORS_ORIGINS are allowed, never "*". This is NOT a login:
// it only controls browsers, so the token checks below still do the real
// protecting. The phone app sends no Origin and isn't affected.
// "credentials" lets the browser send and keep the website's locked login cookie (see
// utils/sessionCookie.js). It is only ever granted to the exact addresses above, and the cookie is
// only used on the sign-in routes; everything else still uses the token in a header.
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    // No Origin header (phone app, curl): fine. Otherwise it must match exactly.
    callback(null, !origin || config.corsOrigins.includes(origin) ? (origin ?? false) : false);
  },
}));

// Overall limit: 100 requests a minute per visitor
app.use(rateLimit({
  windowMs: 60 * 1000,
  limit: config.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a minute and try again.' },
}));

// A stricter limit on the routes where people type passwords or send
// tokens. Each route gets its OWN counter. They go BEFORE the body is
// read, so a flood is turned away before any work is done. A request past
// the limit gets 429 and never reaches the route.
function makeAuthLimiter(limit) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please wait a minute and try again.' },
  });
}
app.post('/auth/signup', makeAuthLimiter(config.authRateLimitMax));
// Signing up has a second, slower limit as well: 10 tries an HOUR per visitor. The sign-up form has to say
// "Email already registered" (people forget they already have an account), and that answer could be used
// to test whether somebody has an account here. One person can still see it; testing thousands of
// addresses this way would take weeks. Every try counts, whether or not an account was made.
app.post('/auth/signup', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.signupHourlyMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-up tries from this connection. Please try again in an hour.' },
}));
// Feedback can be sent by anybody (signed in or not), so it has an hourly limit per visitor: nobody can flood the inbox
app.post('/feedback', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.feedbackHourlyMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'You have sent a lot of feedback this hour. Please try again a little later.' },
}));
// The chat assistant sign-in (see routes/oauth.js). Any assistant may introduce itself, and that writes a row, so it
// has an hourly limit per visitor; the other two steps anybody may reach have a per-minute limit.
app.post('/oauth/register', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.oauthRegisterHourlyMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many_requests', error_description: 'Please try again later.' },
}));
app.post('/oauth/token', makeAuthLimiter(30));
app.get('/oauth/authorize', makeAuthLimiter(30));
app.post('/auth/login', makeAuthLimiter(config.authRateLimitMax));
// Picking a username says when a name is taken, so it is limited like the other sign-in routes
app.put('/auth/username', makeAuthLimiter(config.authRateLimitMax));
app.post('/auth/google', makeAuthLimiter(config.authRateLimitMax));
app.post('/auth/forgot', makeAuthLimiter(config.authRateLimitMax));
app.post('/auth/reset', makeAuthLimiter(config.authRateLimitMax));
app.delete('/auth/account', makeAuthLimiter(config.authRateLimitMax));
// The app refreshes more often, so it gets twice the tries
app.post('/auth/refresh', makeAuthLimiter(config.authRateLimitMax * 2));

// The two routes that really need big bodies (a whole binder's cards, a
// .csv file) get a bigger limit. Sign-in is checked FIRST, so a stranger
// can't make us read a huge body. Once read, the normal reader below skips it.
// Each account's big saves take turns (oneBigSaveAtATime), and wait BEFORE their contents are read, so a
// burst of them can't fill the server's memory (see utils/bigSaves.js)
app.put('/binders/:id/cards', requireAuth, oneBigSaveAtATime, express.json({ limit: '25mb' }));
app.put('/lists/:id/cards', requireAuth, oneBigSaveAtATime, express.json({ limit: '10mb' }));
app.put('/decks/:id/cards', requireAuth, oneBigSaveAtATime, express.json({ limit: '10mb' }));
// A PRISM set with a lot painted can be large too (the route itself refuses a set over 2 MB)
app.put('/prism/:clientId', requireAuth, requirePrism, express.json({ limit: '3mb' }));
app.post('/binders/import', requireAuth, oneBigSaveAtATime, express.json({ limit: '10mb' }));
// A scanner photo (a JPEG sent as text) for training: only trainers (and admins), checked BEFORE the photo is read
app.post('/training', requireAuth, requireTrainer, express.json({ limit: '3mb' }));

// The Gatekeeper's results from the owner's computer: the upload key is checked BEFORE the body is read
app.post('/gatekeeper/report', requireGatekeeperKey, express.json({ limit: '1mb' }));

// Everything else: JSON bodies up to 100 KB
app.use(express.json({ limit: '100kb' }));

// Simple "is it alive" routes (no sign-in needed)
app.get('/api/health', (req, res) => res.json({ ok: true }));
// The deeper check, for the once-an-hour watcher on GitHub (see .github/workflows/health-check.yml): it asks the
// database, Scryfall and file storage (utils/serviceChecks.js). There is no account to sign in with, so it needs
// the secret HEALTH_TOKEN, sent in a header. Without that setting on the server the route does not exist (404), so
// nobody can use it to make this server ask Scryfall or wake the database. It answers 503 when something is down,
// which is what makes the watcher's run fail (and GitHub email the owner).
app.get('/api/health/deep', async (req, res) => {
  const wanted = process.env.HEALTH_TOKEN ?? '';
  if (wanted.length < 16) return res.status(404).json({ error: 'Route not found' });
  const sent = String(req.get('x-health-token') ?? '');
  const a = Buffer.from(sent);
  const b = Buffer.from(wanted);
  // Compared in a way that takes the same time however many letters match
  if (a.length !== b.length || !timingSafeEqual(a, b)) return res.status(401).json({ error: 'Not allowed' });
  try {
    const report = await serviceReport();
    return res.status(report.overall === 'down' ? 503 : 200).json(report);
  } catch {
    return res.status(503).json({ overall: 'down', services: [] });
  }
});
app.get('/api/hello', (req, res) => res.json({ message: 'Hello from the WUBRG\'r server' }));
// The real routes
app.use('/auth', authRouter);
// requireAuth is mounted ONCE for each whole router, so no route can
// forget it (a route without it would crash on a missing req.user)
app.use('/binders', requireAuth, bindersRouter);
app.use('/lists', requireAuth, listsRouter);
app.use('/decks', requireAuth, decksRouter);
// Share links: the owner makes and removes them (signed in)...
app.use('/shares', requireAuth, sharesRouter);
// ...and anybody holding a link may look through it, with no account. It has its own limit (30 a minute per
// visitor), because it is the one route that hands out cards to strangers.
app.use('/shared', rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a minute and try again.' },
}), sharedRouter);
// The person's app settings (theme, page layout...), so they follow them
app.use('/settings', requireAuth, settingsRouter);
// Feedback: anybody may send it; a signed-in person is recognised (and told to the owner) but not required
app.use('/feedback', optionalAuth, feedbackRouter);
// How full the person's account is (the storage bar in Settings)
app.use('/usage', requireAuth, usageRouter);
// The Gatekeeper's upload (the key, checked above and again here, stands in for a sign-in)
app.use('/gatekeeper', requireGatekeeperKey, gatekeeperRouter);
// Searching the Help by meaning: signed in only, and each person gets 10 searches a minute (every search asks the
// AI service, which has a daily allowance, so nobody can use it all up)
app.use('/help-search', requireAuth, rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 10),
  keyGenerator: (req) => req.user.sub,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "That's a lot of searches. Please wait a minute and try again." },
}), helpSearchRouter);
// How many written answers are left today in the Help search and the Magic rules search (read-only: no AI is asked)
app.use('/answers-left', requireAuth, answersLeftRouter);
// Searching the Magic Comprehensive Rules (the Help screen's "Search the Magic rules" switch): signed in only, 10
// questions a minute for each person, and its own smaller daily limit on written answers (see utils/answer.js)
app.use('/rules-search', requireAuth, rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 10),
  keyGenerator: (req) => req.user.sub,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "That's a lot of searches. Please wait a minute and try again." },
}), rulesSearchRouter);
// The person's PRISM sets (only accounts with the PRISM right, and admins)
app.use('/prism', requireAuth, requirePrism, prismRouter);
// The AI scanner's files (only accounts with the AI scanner right, and admins).
// They are big downloads, so this route has its own, stricter limit per
// visitor (30 requests a minute: a whole download is only 5 requests).
app.use('/ai', rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a minute and try again.' },
}), requireAuth, requireAiScan, aiFilesRouter);
// Scanner photos for training (only accounts with the trainer right, and admins). Photos are small, but each
// person gets their own limit of 60 a minute so a runaway loop can't fill the database.
app.use('/training', rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 60),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a minute and try again.' },
}), requireAuth, requireTrainer, trainingRouter);
// Card information from Scryfall, for logged-in people only (each person
// has their own limit per minute, so nobody can use up the shared allowance)
app.use('/scryfall', requireAuth, makeScryfallRouter(config.scryfallRateLimitMax));
// Reading a deck from an Archidekt or Moxfield link (the browser can't ask them itself)
app.use('/import', requireAuth, createImportRouter());
// Which two-card combos a deck has (asks Commander Spellbook, remembers the answer for a few hours)
// (Where it gets its answers from is the COMBO_SOURCE setting: the website, the local daily list, or both; see utils/comboSource.js)
app.use('/combos', requireAuth, createCombosRouter(createComboSource({ api: spellbook, local: localCombos })));
// The chat assistant sign-in: its "business cards" and its steps (each route checks its own sign-in where it needs one)
app.use('/.well-known', discoveryRouter);
app.use('/oauth', oauthRouter);
// The person's own switches for what a chat assistant may change (the app's login only: a chat token is refused here)
app.use('/chat-access', requireAuth, chatAccessRouter);
// The chat door itself: a chat assistant (with a token from the sign-in above) looks at one person's cards and decks,
// and changes a deck only where the person has switched that on (see routes/chatAccess.js and utils/mcpDeckEdit.js).
// Each connection gets 60 requests a minute, so a runaway chat can't hammer the server.
app.use('/mcp', requireMcpToken, rateLimit({
  windowMs: 60 * 1000,
  limit: Math.min(config.rateLimitMax, 60),
  keyGenerator: (req) => req.mcpGrant,
  standardHeaders: true,
  legacyHeaders: false,
  message: { jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests. Please wait a minute and try again.' }, id: null },
}), mcpRouter);
app.use('/admin', requireAuth, requireAdmin, adminRouter);

// Anything else: a plain 404 that never repeats the address back
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// The safety net for errors nobody caught: always last
app.use(errorHandler);

export default app;
