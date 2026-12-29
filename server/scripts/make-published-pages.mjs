/* =====================================================================
   WRITE THE TWO PUBLISHED PAGES FROM THE DOCUMENTS
   The "WUBRG'r Data Model" and "WUBRG'r API Map" pages are made from
   docs/data-model.md and docs/api.md (which are themselves checked against
   the code by tests/docs/docsMatchCode.test.js), so the pages cannot say
   something the documents do not. Only the diagrams, the look and a few
   sentences are written here by hand.
   Run it from the server folder after changing the documents:
     node scripts/make-published-pages.mjs
   It writes docs/pages/data-model.html and docs/pages/api-map.html (the
   page content only: no <html> or <body>, the publishing step adds those).
   Then publish those two files to the two pages. A test
   (tests/docs/publishedPages.test.js) checks that every route and every
   table is on its page.
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// (Windows can hand us lines ending in CR LF; they are read as plain line ends so the pages come out the same everywhere)
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8').replace(/\r\n/g, '\n');

// ---------- Small helpers ----------

// Make text safe to put inside a web page
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A line of the documents as page text: `code` and **bold** become tags
const inline = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
// The cells of one table row of a document ("| a | b |" gives ["a", "b"])
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// ---------- Read docs/api.md ----------

// { rules: [text], sections: [{ title, who, notes: [text], rows: [{ address, send, back, errors }] }] }
export function readApi() {
  const lines = read('docs', 'api.md').split('\n');
  const sections = [];
  const rules = [];
  let count = 0;
  let current = null;
  for (const line of lines) {
    const heading = line.match(/^## (.+)/);
    if (heading) { current = { title: heading[1], who: '', notes: [], rows: [] }; sections.push(current); continue; }
    if (!current) { const m = line.match(/^(\d+) endpoints/); if (m) count = Number(m[1]); continue; }
    if (current.title === 'Rules for every endpoint') { if (line.startsWith('- ')) rules.push(line.slice(2)); continue; }
    if (line.startsWith('Who can use it:')) { current.who = line; continue; }
    if (line.startsWith('|')) {
      const parts = cells(line);
      // Only real routes are rows (the header row and the dashes under it are not)
      if (!/^`?(GET|POST|PUT|PATCH|DELETE) \//.test(parts[0])) continue;
      current.rows.push({ address: parts[0].replace(/^`|`$/g, ''), send: parts[1], back: parts[2], errors: parts[3] });
      continue;
    }
    if (line.trim() !== '') current.notes.push(line.trim());
  }
  return { count, rules, sections: sections.filter((s) => s.title !== 'Rules for every endpoint') };
}

// ---------- Read docs/data-model.md ----------

// [{ title, name, about, columns: [{ name, type, required, def }], rules: [text] }]
export function readModel() {
  const lines = read('docs', 'data-model.md').split('\n');
  const tables = [];
  let current = null;
  for (const line of lines) {
    const heading = line.match(/^## (.+)/);
    if (heading) { current = heading[1] === 'How the tables connect' ? null : { title: heading[1], name: '', about: '', columns: [], rules: [] }; if (current) tables.push(current); continue; }
    if (!current) continue;
    const about = line.match(/^`([a-z_]+)` · (.+)/);
    if (about) { current.name = about[1]; current.about = about[2]; continue; }
    if (line.startsWith('|')) {
      const parts = cells(line);
      if (parts[0] === 'Column' || /^-+$/.test(parts[0])) continue;
      current.columns.push({ name: parts[0], type: parts[1], required: parts[2], def: parts[3] });
      continue;
    }
    const rules = line.match(/^Rules the database enforces: (.+)\./);
    if (rules) current.rules = [...rules[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  }
  return tables;
}

// ---------- The look (shared by both pages) ----------

const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap">';

// groups: [[name, light colour, dark colour]]. The first is used for the page's "owner" highlight (see ownVar)
function css(groups, ownVar, extra = '') {
  const light = groups.map(([n, l]) => `--${n}: ${l};`).join(' ');
  const dark = groups.map(([n, , d]) => `--${n}: ${d};`).join(' ');
  const outline = groups.map(([n]) => `svg .${n} .box { stroke: var(--${n}); }`).join('\n  ');
  const lead = groups.map(([n]) => `svg .lead.${n} .t { fill: var(--${n}); }`).join('\n  ');
  const pills = groups.map(([n]) => `.${'group'}.${n} .pill, .lane.${n} .pill { color: var(--${n}); }`).join('\n  ');
  return `<style>
  /* ---- Colours and fonts: every colour comes from these names. Each group has its own colour,
         so you can follow it from the diagram to the lists below it. ---- */
  :root {
    --bg: #f6f8fb; --panel: #ffffff; --fg: #17212e; --muted: #586578; --line: #c8d1dd;
    ${light}
    --head: 'Space Grotesk', 'Segoe UI', sans-serif;
    --body: 'Inter', 'Segoe UI', system-ui, sans-serif;
    --mono: ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }
  /* The dark version of the same colours, used when the viewer's device is in dark mode */
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: #0e141c; --panel: #151d28; --fg: #e5ebf3; --muted: #9aa8ba; --line: #2b3646;
      ${dark} color-scheme: dark;
    }
  }
  :root[data-theme="dark"] {
    --bg: #0e141c; --panel: #151d28; --fg: #e5ebf3; --muted: #9aa8ba; --line: #2b3646;
    ${dark} color-scheme: dark;
  }

  /* ---- The page: one centred column with room at the sides ---- */
  body {
    background: var(--bg); color: var(--fg); font-family: var(--body); line-height: 1.55;
    padding-block: 28px 48px;
    padding-left: max(16px, env(safe-area-inset-left, 0px));
    padding-right: max(16px, env(safe-area-inset-right, 0px));
  }
  main { max-width: 1040px; margin: 0 auto; display: grid; gap: 36px; }
  h1, h2 { font-family: var(--head); text-wrap: balance; margin: 0; }
  h1 { font-size: 1.9rem; line-height: 1.15; }
  h2 { font-size: 1.2rem; }
  p { margin: 0; }
  .lede { color: var(--muted); max-width: 66ch; margin-top: 8px; }

  /* ---- The headline numbers ---- */
  .facts { display: flex; flex-wrap: wrap; gap: 8px 28px; margin-top: 16px; font-size: 0.9rem; color: var(--muted); }
  .facts b { color: var(--fg); font-family: var(--head); font-size: 1.15rem; margin-right: 4px; font-variant-numeric: tabular-nums; }

  /* ---- Each diagram sits in a figure. It scrolls sideways inside its own box on a narrow screen. ---- */
  figure { margin: 0; display: grid; gap: 10px; }
  .scroll { overflow-x: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 12px; }
  figcaption { color: var(--muted); font-size: 0.88rem; max-width: 80ch; }
  svg { display: block; width: 100%; min-width: 820px; height: auto; }

  /* ---- Drawing styles: boxes, text and arrows (the diagram's own CSS has to live here) ---- */
  svg .box { fill: var(--panel); stroke: var(--line); stroke-width: 1.5; }
  svg .dash { stroke-dasharray: 5 4; }
  svg .t { fill: var(--fg); font: 600 13px var(--body); }
  svg .s { fill: var(--muted); font: 400 11px var(--body); }
  svg .arrow, svg .bus { stroke: var(--muted); stroke-width: 1.5; fill: none; }
  svg #head path { fill: var(--muted); }
  ${outline}
  ${lead}

  /* ---- The lists of routes or records under the first diagram ---- */
  .lanes, .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
  .lane, .group { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 16px; min-width: 0; display: grid; gap: 10px; align-content: start; }
  .pill { justify-self: start; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; padding: 2px 10px; border-radius: 99px; border: 1.5px solid currentColor; }
  .lane h3 { font-family: var(--head); font-size: 1rem; margin: 0; }
  ${pills}
  .lane ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: 0.85rem; }
  .lane li { display: grid; gap: 2px; }
  .lane li b { font-weight: 600; }
  code { font-family: var(--mono); font-size: 0.8rem; color: var(--muted); overflow-wrap: anywhere; }
  .lane p { font-size: 0.85rem; color: var(--muted); }

  /* ---- The short list of rules at the bottom ---- */
  .rules { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px 28px; margin: 0; padding: 0; list-style: none; }
  .rules li { font-size: 0.92rem; }
  .rules b { display: block; font-family: var(--head); }
  .rules span { color: var(--muted); }
  footer { color: var(--muted); font-size: 0.82rem; }

  /* ---- Tables: each sits in a box that scrolls sideways on a narrow screen ---- */
  .tables { display: grid; gap: 22px; }
  .tbl { overflow-x: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; }
  .tbl table { border-collapse: collapse; width: 100%; min-width: 620px; font-size: 0.84rem; }
  .tbl th, .tbl td { text-align: left; vertical-align: top; padding: 6px 12px; border-top: 1px solid var(--line); }
  .tbl thead th { border-top: 0; font-weight: 600; color: var(--muted); }
  .tbl td code { color: var(--fg); }
  /* The owner field of each record, picked out */
  .tbl tr.own td { background: color-mix(in srgb, var(${ownVar}) 16%, transparent); font-weight: 600; }
  .tables h3 { font-family: var(--head); font-size: 1rem; margin: 0; }
  .tables p { font-size: 0.85rem; color: var(--muted); margin-bottom: 6px; }
${extra}</style>`;
}

// ---------- API MAP ----------

// Which lane a route belongs in (the access level it needs)
const PUBLIC = /^(GET \/api\/|POST \/auth\/(signup|login|google|refresh|logout|forgot|reset)$|POST \/feedback$|GET \/shared\/|GET \/\.well-known\/|POST \/oauth\/(register|token|revoke)$|GET \/oauth\/authorize$)/;
export function laneOf(address) {
  if (address === 'POST /mcp') return 'chat';
  if (PUBLIC.test(address)) return 'pub';
  if (/^[A-Z]+ \/(admin|ai|training|gatekeeper)\b/.test(address)) return 'admin';
  if (/^[A-Z]+ \/(scryfall|import|combos)\b/.test(address)) return 'shared';
  return 'own';
}

// One lane of the first diagram: a header box, then four boxes joined by arrows
function lane(y, cls, header, boxes) {
  const mid = y + 35;
  const text = (cx, [a, b, c], bold) => `<text x="${cx}" y="${y + 26}" text-anchor="middle" class="t b">${esc(a)}</text><text x="${cx}" y="${y + 46}" text-anchor="middle" class="s">${esc(b)}</text><text x="${cx}" y="${y + 61}" text-anchor="middle" class="s">${esc(c)}</text>`;
  const xs = [230, 426, 622, 818];
  let svg = `<line x1="8" y1="${mid}" x2="18" y2="${mid}" class="arrow ${cls}" marker-end="url(#head)"/>\n`;
  svg += `<g class="${cls} lead"><rect x="20" y="${y}" width="170" height="70" rx="6" class="box"/>${text(105, header)}</g>\n`;
  boxes.forEach((b, i) => {
    if (i > 0) svg += `<line x1="${xs[i - 1] + 162}" y1="${mid}" x2="${xs[i] - 2}" y2="${mid}" class="arrow" marker-end="url(#head)"/>\n`;
    const dash = i === 3 && b[3] ? ' dash' : '';
    svg += `<g class="${cls}"><rect x="${xs[i]}" y="${y}" width="160" height="70" rx="6" class="box${dash}"/>${text(xs[i] + 80, b)}</g>\n`;
  });
  return svg;
}

export function buildApiMap(api = readApi()) {
  const all = api.sections.flatMap((s) => s.rows.map((r) => r.address));
  const n = { pub: 0, own: 0, shared: 0, admin: 0, chat: 0 };
  for (const address of all) n[laneOf(address)] += 1;
  const total = all.length;
  const tables = readModel().length;

  const defs = '<defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>';
  const top = `<g class="plain"><rect x="20" y="20" width="160" height="70" rx="6" class="box"/><text x="100" y="46" text-anchor="middle" class="t b">App or website</text><text x="100" y="66" text-anchor="middle" class="s">HTTPS + Bearer token</text></g>
<line x1="182" y1="55" x2="214" y2="55" class="arrow" marker-end="url(#head)"/>
<g class="plain"><rect x="216" y="20" width="160" height="70" rx="6" class="box"/><text x="296" y="46" text-anchor="middle" class="t b">CORS + helmet</text><text x="296" y="66" text-anchor="middle" class="s">only listed sites read</text><text x="296" y="81" text-anchor="middle" class="s">safety headers</text></g>
<line x1="378" y1="55" x2="410" y2="55" class="arrow" marker-end="url(#head)"/>
<g class="plain"><rect x="412" y="20" width="160" height="70" rx="6" class="box"/><text x="492" y="46" text-anchor="middle" class="t b">Rate limit</text><text x="492" y="66" text-anchor="middle" class="s">100 a minute per visitor</text><text x="492" y="81" text-anchor="middle" class="s">strict on sign-in</text></g>
<line x1="574" y1="55" x2="606" y2="55" class="arrow" marker-end="url(#head)"/>
<g class="plain"><rect x="608" y="20" width="160" height="70" rx="6" class="box"/><text x="688" y="46" text-anchor="middle" class="t b">Body reader</text><text x="688" y="66" text-anchor="middle" class="s">JSON up to 100 KB</text><text x="688" y="81" text-anchor="middle" class="s">card saves 10-25 MB</text></g>
<line x1="770" y1="55" x2="802" y2="55" class="arrow" marker-end="url(#head)"/>
<g class="plain"><rect x="804" y="20" width="160" height="70" rx="6" class="box"/><text x="884" y="46" text-anchor="middle" class="t b">Router</text><text x="884" y="66" text-anchor="middle" class="s">picks a lane by URL</text><text x="884" y="81" text-anchor="middle" class="s">404 if none match</text></g>
<polyline points="884,90 884,128 8,128 8,585" class="bus"/>
<text x="450" y="120" text-anchor="middle" class="s">routed by URL</text>
`;
  const lanes = [
    lane(150, 'pub', [`Public · ${n.pub}`, '/api/health, /auth/*', '/.well-known, /oauth'], [
      ['Read credentials', 'password, Google token,', 'refresh token or code'],
      ['Check them', 'bcrypt or token hash', 'one 401 for any failure'],
      ['Issue session', 'access token 15 min', 'refresh token 60 days'],
      ['Postgres', 'users, refresh tokens,', 'resets, chat-app sign-in'],
    ]),
    lane(250, 'own', [`Signed in · ${n.own}`, 'own data: /binders /lists', '/decks /settings /chat-access'], [
      ['requireAuth', 'JWT valid + account', 'still exists, else 401'],
      ['Validate', 'known fields only', '400 on anything bad'],
      ['Owner filter', '{ owner: token.sub }', "else 404 'Not found'"],
      ['Postgres', 'binders, lists, decks,', 'prism, settings, switches'],
    ]),
    lane(350, 'shared', [`Signed in · ${n.shared}`, 'shared card data:', '/scryfall /import /combos'], [
      ['requireAuth', 'JWT valid + account', 'still exists, else 401'],
      ['Per-user limit', 'counted by user id,', 'not by address'],
      ['Cache', 'Scryfall answers saved;', 'old one used if down'],
      ['Outside sites', 'Scryfall, Archidekt,', 'Moxfield, Spellbook', true],
    ]),
    lane(450, 'admin', [`Special rights · ${n.admin}`, '/admin, /ai, /training', 'admin, aiscan, trainer'], [
      ['requireAuth', 'JWT valid + account', 'still exists, else 401'],
      ['Right check', 'needs that right,', 'else 403'],
      ['Limited jobs', "never others' binders,", 'lists, decks or activity'],
      ['Postgres + R2', 'users in Postgres; scanner', 'files + photos in R2'],
    ]),
    lane(550, 'chat', [`Chat assistants · ${n.chat}`, 'POST /mcp', 'a token from the sign-in'], [
      ['requireMcpToken', 'chat token only (not the', "app's login), else 401"],
      ['Per-connection limit', '60 requests a minute', 'for each connection'],
      ['Chat tools', 'look, or change a deck', 'that is switched on'],
      ['Postgres', 'cards, decks, switches,', 'activity log'],
    ]),
  ].join('');
  const diagram1 = `<svg viewBox="0 0 1000 640" role="img" aria-label="Every request passes CORS, a rate limit and a body reader, then the router sends it down one of five lanes: public, signed in for your own data, signed in for shared card data, special rights only, or the chat assistants' door.">\n${defs}\n${top}${lanes}</svg>`;

  // The five lists under the first diagram
  const li = (title, routes) => `<li><b>${esc(title)}</b><code>${esc(routes)}</code></li>`;
  const laneBox = (cls, pill, title, items, note) => `<div class="lane ${cls}">
      <span class="pill">${esc(pill)}</span>
      <h3>${esc(title)}</h3>
      <ul>
        ${items.join('\n        ')}
      </ul>
      ${note ? `<p>${note}</p>` : ''}
    </div>`;
  const laneLists = [
    laneBox('pub', 'Public', `No token needed (${n.pub})`, [
      li('Health (3)', 'GET /api/health, /api/hello, /api/health/deep (the last needs a secret header)'),
      li('Sign up and in (3)', 'POST /auth/signup, /login, /google'),
      li('Stay signed in (2)', 'POST /auth/refresh, /logout'),
      li('Recover an account (2)', 'POST /auth/forgot, /reset'),
      li('Send feedback (1)', 'POST /feedback'),
      li('Look through a share link (1)', 'GET /shared/:token'),
      li("Chat assistants' business cards (3)", 'GET /.well-known/oauth-protected-resource (+ /mcp), /oauth-authorization-server'),
      li('Chat app sign-in (4)', 'POST /oauth/register, /token, /revoke · GET /oauth/authorize'),
    ], 'The sign-in routes have their own stricter rate limit.'),
    laneBox('own', 'Signed in', `Your own data (${n.own})`, [
      li('Binders (9)', 'GET, POST /binders · POST /binders/import · GET, PUT, DELETE /binders/:id · GET, PUT /binders/:id/cards · GET /binders/:id/export'),
      li('Lists (7) and decks (7)', 'GET, POST /lists, /decks · GET, PUT, DELETE /:id · GET, PUT /:id/cards'),
      li('Settings (2)', 'GET, PUT /settings'),
      li('PRISM (3), prism right', 'GET /prism · PUT, DELETE /prism/:clientId'),
      li('Account (3)', 'PUT /auth/username · POST /auth/logout-all · DELETE /auth/account'),
      li('Sharing (3)', 'GET, POST /shares · DELETE /shares/:kind/:itemId'),
      li('Usage, Help search, rules search, answers left (4)', 'GET /usage · POST /help-search · POST /rules-search · GET /answers-left'),
      li('Chat editing switches (4)', 'GET, PUT /chat-access · PUT /chat-access/decks/:id · POST /chat-access/decks/:id/undo'),
      li('Chat connections (4)', 'GET, POST /oauth/consent · GET /oauth/connections · DELETE /oauth/connections/:id'),
    ], 'A chat assistant\'s token is refused on every one of these.'),
    laneBox('shared', 'Signed in', `Shared card data (${n.shared})`, [
      li('Scryfall lookups (9)', 'GET /scryfall/names, /sets, /cards/named, /cards/set/:set/:number (+ /languages), /cards/id/:id (+ /prints, /rulings) · POST /scryfall/cards/collection'),
      li('Deck import (1)', 'GET /import/deck?url='),
      li('Combo check (1)', 'POST /combos'),
    ], 'Nothing here belongs to a user. Each person gets their own per-minute limit.'),
    laneBox('admin', 'Special rights', `Admin and scanner (${n.admin})`, [
      li('Admin (10)', 'GET /admin/storage, /health, /services, /help-search, /users, /users/:id/usage, /chat-activity · POST /admin/help-search/update · PATCH, DELETE /admin/users/:id'),
      li('Scanner files (1), aiscan right', 'GET /ai/:file'),
      li('Training photos (4), trainer right', 'POST, GET /training · DELETE /training/scan/:scanId · GET /training/:id/photo'),
    ], "Admins can't open anyone's binders, lists or decks, and <code>GET /admin/chat-activity</code> shows only the signed-in admin's own lines. Nobody can change their own role, and the last admin can't be removed. <code>GET /admin/health?range=1h|24h|7d|30d</code> returns counts only; it never says who asked."),
    laneBox('chat', 'Chat assistants', `The chat door (${n.chat})`, [
      li('Chat door (1)', 'POST /mcp'),
    ], 'Only a token from the chat sign-in opens it (the app\'s own login is refused). It looks at one person\'s cards and decks, changes a deck only where the person has switched that on, and has no way to delete a deck. Every tool call, including a refusal, leaves a line in the activity log.'),
  ].join('\n    ');

  // Every group of routes, as a table
  const tableFor = (s) => `<div>
      <h3>${esc(s.title)}</h3>
      <p>${inline(s.who)}</p>
      ${s.notes.map((note) => `<p>${inline(note)}</p>`).join('\n      ')}
      <div class="tbl"><table>
        <thead><tr><th>Address</th><th>You send</th><th>You get back</th><th>Errors</th></tr></thead>
        <tbody>
          ${s.rows.map((r) => `<tr><td><code>${esc(r.address)}</code></td><td>${inline(r.send)}</td><td>${inline(r.back)}</td><td>${inline(r.errors)}</td></tr>`).join('\n          ')}
        </tbody>
      </table></div>
    </div>`;

  // The second diagram: what belongs to whom
  const rec = (y, name, note, x = 230, width = 150) => `<g class="own"><rect x="${x}" y="${y}" width="${width}" height="44" rx="6" class="box"/><text x="${x + width / 2}" y="${y + 27}" text-anchor="middle" class="t b">${esc(name)}</text></g>\n<text x="${x + width + 20}" y="${y + 26}" class="s">${esc(note)}</text>`;
  const own = (y) => `<line x1="152" y1="${y + 22}" x2="228" y2="${y + 22}" class="arrow" marker-end="url(#head)"/><text x="190" y="${y + 16}" text-anchor="middle" class="s">owner</text>`;
  const pair = (y, a, b, noteB, many = '1 to many') => `${own(y)}
<g class="own"><rect x="230" y="${y}" width="150" height="44" rx="6" class="box"/><text x="305" y="${y + 27}" text-anchor="middle" class="t b">${esc(a)}</text></g>
<line x1="382" y1="${y + 22}" x2="468" y2="${y + 22}" class="arrow" marker-end="url(#head)"/><text x="425" y="${y + 16}" text-anchor="middle" class="s">${many}</text>
<g class="own"><rect x="470" y="${y}" width="150" height="44" rx="6" class="box"/><text x="545" y="${y + 27}" text-anchor="middle" class="t b">${esc(b)}</text></g>
${noteB.map((t, i) => `<text x="640" y="${y + 20 + i * 15}" class="s">${esc(t)}</text>`).join('')}`;
  const single = (y, name, note) => `${own(y)}\n${rec(y, name, note)}`;
  const diagram2 = `<svg viewBox="0 0 1000 690" role="img" aria-label="Every binder, list, deck, PRISM set, refresh token, password reset, chat switch, chat activity line and chat connection points back to one User. Cards belong to their binder, list or deck, and a connection's tokens belong to the connection. The Scryfall cache and the chat apps that introduced themselves belong to nobody.">
${defs}
<g class="own lead"><rect x="20" y="16" width="130" height="560" rx="6" class="box"/><text x="85" y="42" text-anchor="middle" class="t b">User</text><text x="85" y="62" text-anchor="middle" class="s">email, username</text><text x="85" y="77" text-anchor="middle" class="s">roles, settings</text></g>
${pair(16, 'Binder', 'Card', ['page + pocket, one card per pocket', 'name up to 60 letters; unique per owner (capitals ignored)'])}
${pair(72, 'List', 'ListCard', ['position 0, 1, 2...', 'name unique per owner'])}
${pair(128, 'Deck', 'DeckCard', ['position + zone + slot', '16 formats; bracket 1-5'])}
${single(184, 'PrismSet', 'decks, pins and paint kept inside the set')}
${single(240, 'RefreshToken', 'only a hash is stored; deletes itself after 60 days')}
${single(296, 'PasswordReset', 'only a hash is stored; deletes itself after 90 minutes')}
${single(352, 'ChatAccess', 'the two chat switches: off until the person turns them on')}
${pair(408, 'Deck', 'DeckChat', ['its own switch and rules for chat', 'DeckChatChange: the newest 10 undoable changes'], 'by deck')}
${single(464, 'ChatAuditLog', 'one line per chat door tool call; kept a year; the deck name is copied in')}
${pair(520, 'OAuthGrant', 'OAuthToken', ['one connection a person allowed', 'only hashes of the tokens are stored'])}
<g class="shared"><rect x="230" y="584" width="390" height="44" rx="6" class="box dash"/><text x="425" y="603" text-anchor="middle" class="t b">ScryfallCache</text><text x="425" y="619" text-anchor="middle" class="s">shared, owned by no one; old rows delete themselves</text></g>
<g class="shared"><rect x="640" y="584" width="340" height="44" rx="6" class="box dash"/><text x="810" y="603" text-anchor="middle" class="t b">OAuthClient</text><text x="810" y="619" text-anchor="middle" class="s">a chat app that introduced itself; owned by no one</text></g>
<g class="shared"><rect x="230" y="636" width="750" height="44" rx="6" class="box dash"/><text x="605" y="655" text-anchor="middle" class="t b">LoginTry, request_stats, recent_errors, help_chunks, help_search_state</text><text x="605" y="671" text-anchor="middle" class="s">shared, owned by no one (login_tries names with no account; the Health numbers; the searchable Help)</text></g>
</svg>`;

  const rulesList = [
    ['Your data stays yours', 'Every lookup adds <code>{ owner: token.sub }</code>. Someone else\'s binder gives the same 404 as one that doesn\'t exist.'],
    ['Two tokens', 'An access token lasts 15 minutes. A refresh token lasts 60 days and is stored only as a hash.'],
    ['Chat assistants have their own door', 'A chat token opens only <code>POST /mcp</code>, and the app\'s login is refused there. Every tool call at the door leaves a line in the activity log.'],
    ['One error shape', '<code>{ "error": "message" }</code> with 400, 401, 403, 404, 409, 413, 429 or 500 (the <code>/oauth</code> routes use the OAuth shape).'],
    ['Saves replace everything', 'Saving a binder\'s, list\'s or deck\'s cards swaps the whole set in one all-or-nothing step.'],
    ['Long lists come in pages', '<code>?page=1&amp;limit=50</code>, at most 100. The total is in the <code>X-Total-Count</code> header.'],
  ].map(([b, t]) => `<li><b>${b}</b><span>${t}</span></li>`).join('\n      ');

  return `<title>WUBRG&#39;r API Map</title>
<meta name="claude:viewport-fit-sides" content="cover">
${FONTS}
${css([['pub', '#1f63c7', '#6ea8ff'], ['own', '#1b7f55', '#52c993'], ['shared', '#a56a10', '#e3ac4c'], ['admin', '#b03c34', '#f0877e'], ['chat', '#6d3fd1', '#b79bff']], '--own')}

<main>
  <!-- The title and the headline numbers -->
  <header>
    <h1>WUBRG'r API Map</h1>
    <p class="lede">How a request reaches the server, which of the ${total} endpoints it can use, and how your own data stays yours.</p>
    <div class="facts">
      <span><b>${total}</b>endpoints</span>
      <span><b>5</b>access levels</span>
      <span><b>${tables}</b>Postgres tables</span>
    </div>
  </header>

  <!-- Diagram 1: the path a request takes, and the five lanes it can be sent down -->
  <figure>
    <div class="scroll">
      ${diagram1}
    </div>
    <figcaption>Every request passes the same three checks, then the router sends it down one lane. Only the public lane works without a token. PRISM routes inside the "own data" lane also need the prism right. Deck import skips the cache and goes straight to Archidekt or Moxfield. The chat door is the only lane a chat assistant's token opens.</figcaption>
  </figure>

  <!-- The same five lanes as plain lists, so the routes can be read and copied -->
  <section class="lanes" aria-label="Endpoints by access level">
    ${laneLists}
  </section>

  <!-- Every endpoint: what goes in and what comes back -->
  <section class="tables" aria-label="What goes in and out">
    <div>
      <h2>What goes in and what comes back</h2>
      ${api.rules.map((r) => `<p>${inline(r)}</p>`).join('\n      ')}
    </div>
    ${api.sections.map(tableFor).join('\n    ')}
  </section>

  <!-- Diagram 2: what belongs to a user, and which records delete themselves -->
  <section style="display: grid; gap: 14px;">
    <h2>What belongs to whom</h2>
    <figure>
      <div class="scroll">
        ${diagram2}
      </div>
      <figcaption>Each record carries an owner, and the server fills that in from the token, never from the request. Cards are separate records so one binder can hold tens of thousands of them and each one is saved, counted and limited on its own.</figcaption>
    </figure>
  </section>

  <!-- The rules that hold for every route -->
  <section style="display: grid; gap: 14px;">
    <h2>Rules every route follows</h2>
    <ul class="rules">
      ${rulesList}
    </ul>
  </section>

  <footer>Written from docs/api.md, which an automatic test checks against the server's route files (every route in the code is in the document, and every route in the document exists), so the page cannot list a route that is not there. Updated 21 December 2026: chat assistant sign-in, the chat door, the chat activity route, the combo check and the services check were added.</footer>
</main>
`;
}

// ---------- DATA MODEL ----------

export function buildDataModel(tables = readModel()) {
  const ownerCount = tables.filter((t) => t.columns.some((c) => c.type === 'link to users')).length;
  const defs = '<defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>';

  const box = (cls, x, y, w, h, title, lines, dashed = false) => `<g class="${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="box${dashed ? ' dash' : ''}"/><text x="${x + w / 2}" y="${y + 24}" text-anchor="middle" class="t">${esc(title)}</text>${lines.map((l, i) => `<text x="${x + w / 2}" y="${y + 42 + i * 16}" text-anchor="middle" class="s">${esc(l)}</text>`).join('')}</g>`;
  const lead = (cls, x, y, w, h, title, lines) => box(`${cls} lead`, x, y, w, h, title, lines);
  // An arrow from the owner bus (x=8) to a box on its left edge
  const stub = (y) => `<line x1="8" y1="${y}" x2="18" y2="${y}" class="arrow" marker-end="url(#head)"/>`;
  const to = (x1, x2, y, label) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="arrow" marker-end="url(#head)"/><text x="${(x1 + x2) / 2}" y="${y - 7}" text-anchor="middle" class="s">${esc(label)}</text>`;

  const diagram = `<svg viewBox="0 0 1000 800" role="img" aria-label="Binders, lists, decks, PRISM sets, share links, chat switches, chat activity lines, chat connections, refresh tokens and password resets each point back to one User through an owner link. Cards belong to a binder, list cards to a list and deck cards to a deck. Chat settings and chat changes belong to a deck. A chat connection's tokens belong to the connection. The Scryfall cache, the AI files and the chat apps that introduced themselves belong to nobody.">
${defs}
<!-- The User, the record everything points back to -->
${lead('acct', 20, 20, 230, 240, 'User', [])}
<text x="135" y="70" text-anchor="middle" class="s">email (unique), username (unique)</text>
<text x="135" y="86" text-anchor="middle" class="s">name, password (hashed), googleId</text>
<text x="135" y="102" text-anchor="middle" class="s">roles: prism, aiscan, trainer, admin</text>
<text x="135" y="118" text-anchor="middle" class="s">rights, pause after wrong passwords</text>
<text x="135" y="134" text-anchor="middle" class="s">"forgot password" email counters</text>
<text x="135" y="150" text-anchor="middle" class="s">settingsSavedAt, lastAccessAt</text>
<text x="135" y="166" text-anchor="middle" class="s">createdAt, updatedAt</text>
<text x="135" y="200" text-anchor="middle" class="s">the "owner" of every record</text>
<text x="135" y="216" text-anchor="middle" class="s">below, except the dashed ones</text>

<!-- Sign-in records that point at the User -->
<line x1="302" y1="60" x2="252" y2="60" class="arrow" marker-end="url(#head)"/><text x="277" y="52" text-anchor="middle" class="s">user</text>
${box('acct', 304, 20, 250, 80, 'RefreshToken', ['tokenHash (unique), family, usedAt', 'expiresAt: cleared at sign-in'])}
<line x1="302" y1="160" x2="252" y2="160" class="arrow" marker-end="url(#head)"/><text x="277" y="152" text-anchor="middle" class="s">user</text>
${box('acct', 304, 120, 250, 80, 'PasswordReset', ['codes[] (fingerprints), one per user', 'expiresAt: 90 minutes, then ignored'])}
<line x1="302" y1="238" x2="252" y2="238" class="arrow" marker-end="url(#head)"/><text x="277" y="230" text-anchor="middle" class="s">user</text>
${box('acct', 304, 214, 250, 46, 'UserSettings', ['one box of settings per user'])}

<!-- Records that belong to nobody -->
${box('sys lead', 620, 20, 170, 80, 'ScryfallCache', ['key (unique), kind, data', 'expiresAt, deleteAt'], true)}
${box('sys lead', 810, 20, 170, 80, 'AI files', ['files in Cloudflare R2', 'aiscan or admin only'], true)}
${box('sys', 620, 130, 170, 80, 'LoginTry', ['names with no account', 'expiresAt: 30 days'], true)}
${box('coll', 810, 130, 170, 80, 'Training photos', ['table + picture in R2', 'owner → User (kept)'])}
<text x="800" y="234" text-anchor="middle" class="s">dashed boxes: shared, no owner</text>
${box('sys', 620, 250, 360, 46, 'Health numbers and Help search', ['request_stats, recent_errors, help_chunks: no owner'], true)}

<!-- The owner link: a line down the left edge into each family -->
<polyline points="20,240 8,240 8,775" class="bus"/>
<text x="30" y="294" class="s">owner (set from the token, never from the request)</text>

<!-- Binder family -->
${stub(345)}
${lead('coll', 20, 310, 230, 70, 'Binder', ['name (1-60), nameLayout, cover, color', 'pages (1-100000), pageLayout'])}
${to(252, 298, 345, '1:many')}
${box('coll', 300, 310, 380, 70, 'Card', ['binder, page, pocket (one card per pocket)', '+ the shared card fields'])}

<!-- List family -->
${stub(435)}
${lead('deck', 20, 400, 230, 70, 'List', ['name (1-100), cover, color, nameLayout', 'unique per owner'])}
${to(252, 298, 435, '1:many')}
${box('deck', 300, 400, 380, 70, 'ListCard', ['list, position, manaCost, typeLine', '+ the shared card fields'])}

<!-- A share link: points at exactly one binder, list or deck -->
${box('coll', 730, 355, 250, 70, 'Share link', ['token (unique), owner → User', 'one binder, list or deck'])}

<!-- Deck family, and the PRISM set that points at decks -->
${stub(525)}
${lead('deck', 20, 490, 230, 70, 'Deck', ['name, format (16 kinds)', 'bracket 1-5'])}
${to(252, 298, 525, '1:many')}
${box('deck', 300, 490, 380, 70, 'DeckCard', ['deck, position, zone (side, command, maybe), slot (0, 1)', '+ manaCost, typeLine + the shared card fields'])}
${box('deck', 730, 490, 250, 70, 'PrismSet', ['clientId, name, corner, decks[], pins[]', 'its decks[] hold Deck ids'])}
<line x1="728" y1="525" x2="682" y2="525" class="arrow dash" marker-end="url(#head)"/><text x="705" y="518" text-anchor="middle" class="s">by id</text>

<!-- The chat door: switches, per-deck settings and undo history, the activity log -->
${stub(625)}
${lead('chat', 20, 590, 230, 70, 'ChatAccess', ['owner (one row per account)', 'deckEditing, newDecks'])}
${box('chat', 300, 590, 380, 70, 'DeckChat and DeckChatChange', ['deck_id → Deck (and owner): editable, rules for chat', 'the newest 10 changes, each with what was before'])}
${box('chat', 730, 590, 250, 70, 'ChatAuditLog', ['owner → User; deck name copied in', 'looked, changed, refused, undone'])}

<!-- Chat connections: who may use the chat door -->
${stub(725)}
${lead('chat', 20, 690, 230, 70, 'OAuthGrant', ['owner → User, client → OAuthClient', 'one connection a person allowed'])}
${to(252, 298, 725, 'its tokens')}
${box('chat', 300, 690, 380, 70, 'OAuthToken and OAuthCode', ['grant → OAuthGrant (code: owner → User)', 'only hashes stored; expired rows cleaned up'])}
${box('sys', 730, 690, 250, 70, 'OAuthClient', ['a chat app that introduced itself', 'no owner; kept after its connections go'], true)}
</svg>`;

  // Groups of records under the diagram
  const g = (cls, pill, items) => `<div class="group ${cls}">
      <span class="pill">${pill}</span>
      ${items.map(([t, text]) => `<div class="ent"><h3>${esc(t)}</h3><ul><li>${text}</li></ul></div>`).join('\n      ')}
    </div>`;
  const ownerNames = (names) => names.map((name) => `<code>${name}</code>`).join(', ');
  const byName = (name) => tables.find((t) => t.name === name);
  const groups = [
    g('acct', 'Accounts and sign-in', [['users and sign-in', ownerNames(['users', 'user_settings', 'refresh_tokens', 'password_resets', 'deleted_logins', 'login_tries'].filter(byName))]]),
    g('coll', 'Collection and sharing', [['binders, lists, decks and links', ownerNames(['binders', 'binder_cards', 'lists', 'list_cards', 'decks', 'deck_cards', 'shares', 'prism_sets', 'training_photos'].filter(byName))]]),
    g('chat', 'Chat assistants', [['sign-in, switches and activity', ownerNames(['oauth_clients', 'oauth_codes', 'oauth_grants', 'oauth_tokens', 'chat_access', 'deck_chat', 'deck_chat_changes', 'chat_audit_log'].filter(byName))]]),
    g('sys', 'System', [['shared, no owner', ownerNames(['scryfall_cache', 'request_stats', 'recent_errors', 'help_chunks', 'help_search_state'].filter(byName))]]),
  ].join('\n    ');

  const tableHtml = (t) => `<div>
      <h3>${esc(t.title)}</h3>
      <p><code>${esc(t.name)}</code> · ${inline(t.about)}</p>
      <div class="tbl"><table>
        <thead><tr><th>Column</th><th>Type</th><th>Required</th><th>Default</th></tr></thead>
        <tbody>
          ${t.columns.map((c) => `<tr${c.type === 'link to users' ? ' class="own"' : ''}><td><code>${esc(c.name)}${c.type === 'link to users' ? ' ★ OWNER' : ''}</code></td><td>${esc(c.type)}</td><td>${esc(c.required)}</td><td>${esc(c.def)}</td></tr>`).join('\n          ')}
        </tbody>
      </table></div>
      ${t.rules.length ? `<p>Rules the database enforces: ${t.rules.map((r) => `<code>${esc(r)}</code>`).join(', ')}.</p>` : ''}
    </div>`;

  return `<title>WUBRG&#39;r Data Model</title>
<meta name="claude:viewport-fit-sides" content="cover">
${FONTS}
${css([['acct', '#1f63c7', '#6ea8ff'], ['coll', '#1b7f55', '#52c993'], ['deck', '#a56a10', '#e3ac4c'], ['sys', '#b03c34', '#f0877e'], ['chat', '#6d3fd1', '#b79bff']], '--coll', `
  .ent { display: grid; gap: 4px; }
  .ent h3 { font-family: var(--head); font-size: 1rem; margin: 0; }
  .ent ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: 0.85rem; }
`)}

<main>
  <!-- The title and the headline numbers -->
  <header>
    <h1>WUBRG'r Data Model</h1>
    <p class="lede">Every record the server keeps, its fields and types, how the records connect, and the owner link that keeps each person's data their own.</p>
    <div class="facts">
      <span><b>${tables.length}</b>tables (the files are in Cloudflare R2)</span>
      <span><b>${ownerCount}</b>point back to an account</span>
      <span><b>10</b>shared card fields</span>
    </div>
  </header>

  <!-- Diagram: how the records connect. Each owned record points back at one User. -->
  <figure>
    <div class="scroll">
      ${diagram}
    </div>
    <figcaption>Each coloured box is one PostgreSQL table, or a small group of related ones (the pictures of the scanner photos and the AI files are files in Cloudflare R2). Every arrow from the left edge is the owner link, and the database itself makes sure it points at a real account. Cards are their own rows, not stored inside a binder, so one binder can hold thousands. Deleting an account deletes everything it owns; deleting a binder, list or deck deletes only its own cards. A deck card and a binder card are never linked, so removing one never touches the other.</figcaption>
  </figure>

  <!-- Which table is in which group -->
  <section class="groups" aria-label="Tables by group">
    ${groups}
  </section>

  <!-- Every field of every record, with its type -->
  <section class="tables" aria-label="Fields of every record">
    <div>
      <h2>Every column and its type</h2>
      <p>Types: <b>text</b>, <b>whole number</b>, <b>true/false</b>, <b>date and time</b>, <b>link</b> (to a row in another table), <b>list of text</b> and <b>box of values</b> (JSON). The highlighted <b>★ OWNER</b> row says who the row belongs to. Ids are text of 24 letters and digits, made by the database. The pictures of the scanner photos and the AI model files are files in Cloudflare R2 (the AI files have no table).</p>
    </div>
    ${tables.map(tableHtml).join('\n    ')}
  </section>

  <!-- The rules that hold for every record -->
  <section style="display: grid; gap: 14px;">
    <h2>Rules every record follows</h2>
    <ul class="rules">
      <li><b>Owner scopes everything</b><span>Every query adds the signed-in user's id as <code>owner</code>. Someone else's record gives the same 404 as a missing one.</span></li>
      <li><b>Names are unique per owner</b><span>Two binders can't both be "Red", ignoring upper and lower case, but two people can each have one.</span></li>
      <li><b>Children carry both ids</b><span>A card holds its binder, list or deck id and the owner, so the check needs no lookup.</span></li>
      <li><b>Secrets are never stored</b><span>Passwords are bcrypt-hashed. Tokens, reset codes and chat sign-in codes keep only a fingerprint.</span></li>
      <li><b>The database enforces the rules</b><span>Unique names and emails, copies from 1 to 999, one card per pocket, https pictures and real links: a mistake in the code cannot break them.</span></li>
      <li><b>Expired rows are cleared when the app is used</b><span>Old tokens, reset codes, chat codes and Scryfall answers are removed when someone uses the app, never on a timer, so the database can sleep. Chat activity lines go after a year.</span></li>
    </ul>
  </section>

  <footer>Written from docs/data-model.md, which is made from the PostgreSQL table definitions (server/db/schema.js) by a script, and checked by a test: every table in the definitions has to be in the document. Updated 21 December 2026: the chat sign-in, chat switches, chat changes and chat activity tables were added.</footer>
</main>
`;
}

// ---------- Write both pages ----------

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'docs', 'pages');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'data-model.html'), buildDataModel());
  fs.writeFileSync(path.join(out, 'api-map.html'), buildApiMap());
  console.log(`Wrote ${out}`);
}
