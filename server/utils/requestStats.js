/* =====================================================================
   THE HEALTH NUMBERS
   Counts what the server is doing, so the admin Health page can show it:
   how many requests, how many failed, and how fast they were.
   HOW IT WORKS
   1. Every finished request is added to a tally kept in the server's
      memory (record). Failed requests also leave a short, cleaned note (recordError).
   2. Once a minute, and ONLY if something happened, the tally is saved to the
      database (flush). No traffic means no saving, so the database can sleep.
   3. The Health page asks for a report (report), which adds the saved rows up
      for the range chosen.
   WHAT IS KEPT: counts per route per hour (never who asked, never a request's
   contents) and the newest 200 failed-request notes. Anything older than
   30 days is deleted. See db/schema.js (request_stats and recent_errors).
   THE SPEED FIGURE: instead of keeping every request's time, each one is put
   into a "speed bucket" (under 25 ms, under 50 ms ...). "p95" means 95 out of
   100 requests were faster than it, so the report gives the top edge of the
   bucket the 95th request falls in (an estimate, as exact as the buckets).
   ===================================================================== */

import { and, desc, gte, lt, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { recentErrors, requestStats } from '../db/schema.js';
import { cleanText, log } from './log.js';

// The top edge of each speed bucket, in milliseconds. A request slower than the last one goes in a final "slower" bucket.
export const SPEED_LIMITS = [25, 50, 100, 200, 400, 800, 1600];
// The table columns for the buckets, in the same order (the last one is "slower")
const SPEED_COLUMNS = ['speedUnder25', 'speedUnder50', 'speedUnder100', 'speedUnder200', 'speedUnder400', 'speedUnder800', 'speedUnder1600', 'speedSlower'];

// How far back each choice on the Health page looks (in hours)
export const RANGES = { '1h': 1, '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };

// Requests that would only add noise: the "is it alive" checks, and the Health page asking for itself
const NOT_COUNTED = new Set(['GET /api/health', 'GET /api/health/deep', 'GET /admin/health', 'GET /admin/services']);
// ...and the browser's automatic "may I?" questions that come before a real request (CORS "preflights", sent
// with the method OPTIONS): they are not work the server does for anybody
const isPreflight = (route) => route.startsWith('OPTIONS ');

// Never keep more than this many failed-request notes in memory waiting to be saved
const MAX_WAITING_ERRORS = 50;
// How long the numbers are kept, and how many failed-request notes
const KEEP_DAYS = 30;
const KEEP_ERRORS = 200;

// What is waiting in memory to be saved: one entry per route per hour, and the failed-request notes
let tally = new Map();
let waitingErrors = [];
// Saving takes turns (a second save waits for the first)
let saving = Promise.resolve();
// When the old rows were last tidied away (once a day is plenty)
let lastTidy = 0;

// Which speed bucket (0 to 7) a time in milliseconds belongs to
export function bucketOf(ms) {
  const i = SPEED_LIMITS.findIndex((limit) => ms < limit);
  return i === -1 ? SPEED_LIMITS.length : i;
}

// The start of the hour a moment falls in
const hourStart = (date) => new Date(Math.floor(date.getTime() / 3600000) * 3600000);

// An empty entry for one route in one hour
const blank = (hour, route) => ({ hour, route, requests: 0, errors: 0, totalMs: 0, speed: new Array(SPEED_LIMITS.length + 1).fill(0) });

// Add one finished request to the tally
export function record({ route, status, ms }, now = new Date()) {
  if (NOT_COUNTED.has(route) || isPreflight(route)) return;
  const hour = hourStart(now);
  const key = `${hour.getTime()}|${route}`;
  const entry = tally.get(key) ?? blank(hour, route);
  entry.requests += 1;
  if (status >= 500) entry.errors += 1;
  entry.totalMs += ms;
  entry.speed[bucketOf(ms)] += 1;
  tally.set(key, entry);
}

// Keep a short note about a failed request (the message is cleaned first, like every log line)
export function recordError({ route, message }, now = new Date()) {
  if (waitingErrors.length >= MAX_WAITING_ERRORS) waitingErrors.shift();
  waitingErrors.push({ at: now, route, message: cleanText(message ?? '').slice(0, 300) });
}

// Empty the memory tally (for the tests)
export function resetStats() {
  tally = new Map();
  waitingErrors = [];
  saving = Promise.resolve();
  lastTidy = 0;
}

// Put saved-but-failed entries back, so they are tried again next minute
function putBack(entries, errors) {
  for (const entry of entries) {
    const key = `${entry.hour.getTime()}|${entry.route}`;
    const have = tally.get(key);
    if (!have) { tally.set(key, entry); continue; }
    have.requests += entry.requests;
    have.errors += entry.errors;
    have.totalMs += entry.totalMs;
    entry.speed.forEach((n, i) => { have.speed[i] += n; });
  }
  waitingErrors = [...errors, ...waitingErrors].slice(-MAX_WAITING_ERRORS);
}

// Save what is waiting. Safe to call at any time and from anywhere; it does nothing when nothing is waiting.
export function flush() {
  saving = saving.then(saveNow);
  return saving;
}

async function saveNow() {
  if (tally.size === 0 && waitingErrors.length === 0) return;
  // Take what is waiting, so requests arriving during the save go into a fresh tally
  const entries = [...tally.values()];
  const errors = waitingErrors;
  tally = new Map();
  waitingErrors = [];
  try {
    if (entries.length > 0) {
      const rows = entries.map((e) => ({
        hour: e.hour,
        route: e.route,
        requests: e.requests,
        errors: e.errors,
        totalMs: e.totalMs,
        ...Object.fromEntries(SPEED_COLUMNS.map((column, i) => [column, e.speed[i]])),
      }));
      // A row for this route and hour may already be saved: ADD to it
      const add = (column) => sql`${requestStats[column]} + excluded.${sql.raw(requestStats[column].name)}`;
      await db().insert(requestStats).values(rows).onConflictDoUpdate({
        target: [requestStats.hour, requestStats.route],
        set: Object.fromEntries(['requests', 'errors', 'totalMs', ...SPEED_COLUMNS].map((column) => [column, add(column)])),
      });
    }
    if (errors.length > 0) await db().insert(recentErrors).values(errors);
    await tidy();
  } catch (err) {
    // The numbers are a convenience: never let a failed save hurt a request. Try again next minute.
    putBack(entries, errors);
    log.warn('health_stats_save_failed', { message: err.message });
  }
}

// Once a day: delete numbers older than 30 days, and failed-request notes beyond the newest 200
async function tidy() {
  if (Date.now() - lastTidy < 24 * 3600000) return;
  lastTidy = Date.now();
  await db().delete(requestStats).where(lt(requestStats.hour, new Date(Date.now() - KEEP_DAYS * 24 * 3600000)));
  await db().execute(sql`delete from recent_errors where at < now() - interval '30 days'
    or id not in (select id from recent_errors order by at desc limit ${KEEP_ERRORS})`);
}

// The speed (p95) for a set of bucket counts: the top edge of the bucket holding the 95th request out of 100.
// Returns { ms, open }: open is true when it falls in the last "slower than 1600 ms" bucket (no top edge).
export function p95Of(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return { ms: null, open: false };
  const target = Math.ceil(total * 0.95);
  let seen = 0;
  for (let i = 0; i < counts.length; i += 1) {
    seen += counts[i];
    if (seen >= target) return i < SPEED_LIMITS.length ? { ms: SPEED_LIMITS[i], open: false } : { ms: SPEED_LIMITS[SPEED_LIMITS.length - 1], open: true };
  }
  return { ms: null, open: false };
}

// Add up the saved numbers for a range ("1h", "24h", "7d" or "30d") into the report the Health page shows
export async function report(range, now = new Date()) {
  // The window starts at the beginning of the hour that many hours ago (the numbers are kept by the hour)
  const start = hourStart(new Date(now.getTime() - RANGES[range] * 3600000));
  const rows = await db().select().from(requestStats).where(gte(requestStats.hour, start));
  const routes = new Map();
  for (const row of rows) {
    const speed = SPEED_COLUMNS.map((column) => row[column]);
    const have = routes.get(row.route) ?? { route: row.route, requests: 0, errors: 0, totalMs: 0, speed: new Array(speed.length).fill(0) };
    have.requests += row.requests;
    have.errors += row.errors;
    have.totalMs += row.totalMs;
    speed.forEach((n, i) => { have.speed[i] += n; });
    routes.set(row.route, have);
  }
  const all = [...routes.values()];
  const requests = all.reduce((a, r) => a + r.requests, 0);
  const errors = all.reduce((a, r) => a + r.errors, 0);
  const overall = p95Of(all.reduce((sum, r) => sum.map((n, i) => n + r.speed[i]), new Array(SPEED_LIMITS.length + 1).fill(0)));
  const minutes = Math.max(1, (now.getTime() - start.getTime()) / 60000);
  const slowest = all
    .filter((r) => r.requests >= 3)
    .map((r) => ({ route: r.route, requests: r.requests, avgMs: Math.round(r.totalMs / r.requests), p95: p95Of(r.speed) }))
    .sort((a, b) => (b.p95.open - a.p95.open) || (b.p95.ms - a.p95.ms) || (b.avgMs - a.avgMs))
    .slice(0, 5)
    .map((r) => ({ route: r.route, requests: r.requests, avgMs: r.avgMs, p95Ms: r.p95.ms, p95Open: r.p95.open }));
  const failed = await db().select().from(recentErrors).where(and(gte(recentErrors.at, start))).orderBy(desc(recentErrors.at)).limit(10);
  return {
    range,
    requests,
    // Two decimals, so a quiet server shows 0.02 a minute and not a flat 0
    requestsPerMin: Math.round((requests / minutes) * 100) / 100,
    errors,
    errorPercent: requests === 0 ? 0 : Math.round((errors / requests) * 1000) / 10,
    p95Ms: overall.ms,
    p95Open: overall.open,
    slowest,
    recentErrors: failed.map((e) => ({ at: e.at, route: e.route, message: e.message })),
  };
}

// Save once a minute for as long as the server runs (the timer never keeps the server alive by itself)
export function startStatsTimer() {
  setInterval(() => { flush(); }, 60000).unref();
}
