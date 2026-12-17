/* =====================================================================
   CHAT ASSISTANT SIGN-IN: THE SMALL TOOLS (OAuth)
   A chat assistant (like Claude) can be allowed to READ one person's
   collection. To do that safely it never sees the password: the person says
   yes on our own page, and the assistant is handed tokens that open only the
   "chat door" (/mcp). This file holds the small, pure pieces the sign-in
   routes use, with no database in it, so they can be tested alone:
   - the two web addresses (this server's, and the website's)
   - making and fingerprinting (hashing) secret strings
   - checking the "PKCE" proof (a one-time secret that stops a stolen code
     from being used by anyone but the assistant that asked for it)
   - checking the web addresses an assistant asks to be sent back to
   Plain JavaScript, no database.
   ===================================================================== */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// How long each thing lives (in milliseconds)
export const CODE_LIFETIME = 5 * 60 * 1000; // the code handed back after "Allow": 5 minutes, one use
export const ACCESS_LIFETIME = 60 * 60 * 1000; // the token that opens the door: 1 hour
export const REFRESH_LIFETIME = 30 * 24 * 60 * 60 * 1000; // the token that gets a new one: 30 days

// The one permission there is: read only
export const SCOPE = 'mcp:read';

// This server's public address, with no slash at the end (set PUBLIC_API_URL to change it, e.g. when testing)
export function apiBase() {
  return (process.env.PUBLIC_API_URL || 'https://api.navypirate83.com').trim().replace(/\/+$/, '');
}

// The website's address, ending in a slash (the same setting the emails use)
export function siteBase() {
  const address = (process.env.APP_URL || 'https://wubrgr.navypirate83.com/').trim();
  return address.endsWith('/') ? address : `${address}/`;
}

// The chat door's own address. A token is made FOR this address and refused anywhere else.
export function mcpResource() {
  return `${apiBase()}/mcp`;
}

// A fingerprint of a secret. Only fingerprints are saved, so a copy of the database can't be used to sign in.
export function sha256Hex(text) {
  return createHash('sha256').update(text).digest('hex');
}

// A new random secret (32 random bytes written as letters and digits), with a short label in front
export function newSecret(label) {
  return `${label}_${randomBytes(32).toString('base64url')}`;
}

// A new id for a chat app that has introduced itself
export function newClientId() {
  return `wc_${randomBytes(16).toString('base64url')}`;
}

// The PKCE proof. The assistant first sends a "challenge" (a fingerprint of a secret it keeps), and later
// shows the secret itself (the "verifier"). They must match, which proves it is the same assistant.
const VERIFIER_SHAPE = /^[A-Za-z0-9._~-]{43,128}$/;
export const CHALLENGE_SHAPE = /^[A-Za-z0-9_-]{43}$/;
export function pkceMatches(verifier, challenge) {
  if (typeof verifier !== 'string' || typeof challenge !== 'string' || !VERIFIER_SHAPE.test(verifier)) return false;
  const expected = Buffer.from(createHash('sha256').update(verifier).digest('base64url'));
  const given = Buffer.from(challenge);
  // Compared in a way that takes the same time however many letters match
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// May this web address be used as a "send the person back here" address? Only secure (https) addresses,
// or an address on the person's own computer (for developer tools), and never one with a password in it
// or a "#" part.
export function isGoodRedirect(value) {
  if (typeof value !== 'string' || value.length > 500) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  if (url.username !== '' || url.password !== '' || url.hash !== '') return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

// A chat app's list of return addresses: 1 to 5, all good, no repeats. Anything else: null.
export function cleanRedirectUris(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > 5 || !list.every(isGoodRedirect)) return null;
  return [...new Set(list)];
}

// A chat app's name as shown on the yes/no screen: plain text only, trimmed, not too long
export function cleanClientName(value) {
  const text = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return text === '' ? 'A chat assistant' : text.slice(0, 80);
}

// Add parameters to a return address (keeping any it already has) and give the result back as text
export function withParams(address, params) {
  const url = new URL(address);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
  }
  return url.toString();
}
