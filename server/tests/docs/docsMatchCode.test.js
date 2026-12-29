/* =====================================================================
   TESTS: THE DOCUMENTS MATCH THE CODE
   docs/data-model.md and docs/api.md are the source for the three
   published pages (Data Model, API Map, Architecture Map). They drifted
   once (tables and routes were added and the pages were not), so these
   checks fail the moment that happens again:
   - every table in db/schema.js is described in docs/data-model.md
   - every route the server answers is listed in docs/api.md, and every
     route listed there really exists
   - the "N endpoints" line in docs/api.md is the real count
   - every "app.use('/something', ...)" in app.js is accounted for here,
     so a NEW router cannot be added without this list (and the docs) learning of it
   No database is needed: it only reads files.
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../db/schema.js';
import { ABOUT } from '../../scripts/dataModelInfo.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.join(here, '..', '..');
const read = (...parts) => fs.readFileSync(path.join(server, ...parts), 'utf8');

// Which file holds each router, the name it is held under in that file, and where app.js mounts it
const MOUNTS = [
  ['auth.js', 'router', '/auth'],
  ['binders.js', 'router', '/binders'],
  ['lists.js', 'router', '/lists'],
  ['decks.js', 'router', '/decks'],
  ['shares.js', 'sharesRouter', '/shares'],
  ['shares.js', 'sharedRouter', '/shared'],
  ['settings.js', 'router', '/settings'],
  ['feedback.js', 'router', '/feedback'],
  ['usage.js', 'router', '/usage'],
  ['helpSearch.js', 'router', '/help-search'],
  ['answersLeft.js', 'router', '/answers-left'],
  ['rulesSearch.js', 'router', '/rules-search'],
  ['prism.js', 'router', '/prism'],
  ['aiFiles.js', 'router', '/ai'],
  ['training.js', 'router', '/training'],
  ['scryfall.js', 'router', '/scryfall'],
  ['importDeck.js', 'router', '/import'],
  ['combos.js', 'router', '/combos'],
  ['oauth.js', 'discoveryRouter', '/.well-known'],
  ['oauth.js', 'oauthRouter', '/oauth'],
  ['chatAccess.js', 'router', '/chat-access'],
  ['mcp.js', 'router', '/mcp'],
  ['gatekeeper.js', 'router', '/gatekeeper'],
  ['admin.js', 'router', '/admin'],
];
// Routes written straight into app.js
const IN_APP = ['GET /api/health', 'GET /api/health/deep', 'GET /api/hello'];

// A route as one comparable text: "GET /decks/:p" (every ":name" becomes ":p" and a trailing slash goes)
const same = (method, address) => `${method.toUpperCase()} ${address.replace(/:[A-Za-z]+/g, ':p').replace(/(.)\/$/, '$1')}`;

// Every route in the code
function routesInCode() {
  const found = new Set(IN_APP);
  for (const [file, variable, prefix] of MOUNTS) {
    const code = read('routes', file);
    const pattern = new RegExp(`^\\s*${variable}\\.(get|post|put|patch|delete)\\(\\s*'([^']*)'`, 'gm');
    for (const match of code.matchAll(pattern)) found.add(same(match[1], `${prefix}${match[2] === '/' ? '' : match[2]}` || '/'));
  }
  return found;
}

// Every route in the API document: the first cell of a table row, such as `GET /admin/users`
function routesInDocs() {
  const found = new Set();
  for (const line of fs.readFileSync(path.join(server, '..', 'docs', 'api.md'), 'utf8').split('\n')) {
    if (!line.startsWith('|')) continue;
    const match = line.match(/^\|\s*`(GET|POST|PUT|PATCH|DELETE) ([^`]+)`/);
    if (match) found.add(same(match[1], match[2]));
  }
  return found;
}

test('every route the server answers is in docs/api.md', () => {
  const docs = routesInDocs();
  const missing = [...routesInCode()].filter((route) => !docs.has(route)).sort();
  expect(missing).toEqual([]);
});

test('every route listed in docs/api.md really exists', () => {
  const code = routesInCode();
  const invented = [...routesInDocs()].filter((route) => !code.has(route)).sort();
  expect(invented).toEqual([]);
});

test('the "N endpoints" line in docs/api.md is the real number', () => {
  const text = fs.readFileSync(path.join(server, '..', 'docs', 'api.md'), 'utf8');
  const said = Number(text.match(/^(\d+) endpoints/m)?.[1]);
  expect(said).toBe(routesInCode().size);
});

test('app.js mounts no router this list does not know about', () => {
  const mounted = [...read('app.js').matchAll(/^app\.use\('(\/[^']*)'/gm)].map((m) => m[1]);
  // Mounts that carry no routes of their own (a rate limit or body reader sitting in front)
  const known = new Set(MOUNTS.map((m) => m[2]));
  expect(mounted.filter((prefix) => !known.has(prefix)).sort()).toEqual([]);
});

test('every table in db/schema.js is described in docs/data-model.md', () => {
  const tables = Object.values(schema).map((value) => { try { return getTableConfig(value).name; } catch { return null; } }).filter(Boolean);
  expect(tables.length).toBeGreaterThan(20);
  const doc = fs.readFileSync(path.join(server, '..', 'docs', 'data-model.md'), 'utf8');
  expect(tables.filter((name) => !(name in ABOUT)).sort()).toEqual([]);
  expect(tables.filter((name) => !doc.includes(`\`${name}\` ·`)).sort()).toEqual([]);
  expect(Object.keys(ABOUT).filter((name) => !tables.includes(name)).sort()).toEqual([]);
});
