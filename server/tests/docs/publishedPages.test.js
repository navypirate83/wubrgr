/* =====================================================================
   TESTS: THE PUBLISHED PAGES SAY WHAT THE DOCUMENTS SAY
   The "Data Model" and "API Map" pages are written by
   scripts/make-published-pages.mjs from docs/data-model.md and docs/api.md
   (which docsMatchCode.test.js checks against the code). These checks make
   sure the pages on disk are fresh and complete:
   - docs/pages/*.html is exactly what the script writes now (so nobody
     changes a document and forgets to rebuild the pages)
   - every route is on the API page, and the numbers in its diagram and
     headline add up (five lanes, one route in exactly one lane)
   - every table and every column is on the Data Model page
   - the pages are well-formed (every opened tag is closed) and say
     nothing like "undefined"
   No database is needed: it only reads files.
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApiMap, buildDataModel, laneOf, readApi, readModel } from '../../scripts/make-published-pages.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const onDisk = (name) => fs.readFileSync(path.join(root, 'docs', 'pages', name), 'utf8').replace(/\r\n/g, '\n');
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const api = readApi();
const rows = api.sections.flatMap((s) => s.rows);
const tables = readModel();

test('the pages on disk are exactly what the script writes now', () => {
  expect(onDisk('api-map.html')).toBe(buildApiMap());
  expect(onDisk('data-model.html')).toBe(buildDataModel());
});

test('every route in docs/api.md is on the API page, and the totals add up', () => {
  const page = buildApiMap();
  expect(rows.length).toBe(api.count);
  for (const row of rows) expect(page).toContain(`<code>${esc(row.address)}</code>`);
  // The headline number and the five lane numbers
  expect(page).toContain(`<b>${rows.length}</b>endpoints`);
  const lanes = { pub: 0, own: 0, shared: 0, admin: 0, chat: 0 };
  for (const row of rows) lanes[laneOf(row.address)] += 1;
  expect(Object.values(lanes).reduce((a, b) => a + b, 0)).toBe(rows.length);
  expect(page).toContain(`Public · ${lanes.pub}`);
  expect(page).toContain(`Signed in · ${lanes.own}`);
  expect(page).toContain(`Signed in · ${lanes.shared}`);
  expect(page).toContain(`Special rights · ${lanes.admin}`);
  expect(page).toContain(`Chat assistants · ${lanes.chat}`);
  // Every section of the document has its own table with the right number of rows
  for (const section of api.sections) {
    expect(page).toContain(`<h3>${esc(section.title)}</h3>`);
  }
  expect((page.match(/<tr><td><code>[A-Z]+ \//g) ?? []).length).toBe(rows.length);
});

test('every table and every column in docs/data-model.md is on the Data Model page', () => {
  const page = buildDataModel();
  expect(tables.length).toBeGreaterThan(20);
  expect(page).toContain(`<b>${tables.length}</b>tables`);
  for (const table of tables) {
    expect(page).toContain(`<code>${table.name}</code> ·`);
    expect(table.columns.length).toBeGreaterThan(0);
    for (const column of table.columns) expect(page).toContain(`<code>${esc(column.name)}`);
  }
  const columnRows = tables.reduce((sum, t) => sum + t.columns.length, 0);
  // One <tr> per column, plus one header row per table
  expect((page.match(/<tr[ >]/g) ?? []).length).toBe(columnRows + tables.length);
});

test('both pages are well-formed and contain no leftovers', () => {
  for (const page of [buildApiMap(), buildDataModel()]) {
    expect(page).not.toMatch(/undefined|\[object|NaN/);
    for (const tag of ['div', 'section', 'table', 'tr', 'td', 'th', 'svg', 'g', 'ul', 'li', 'figure', 'main', 'header', 'footer', 'style']) {
      const opened = (page.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;
      const closed = (page.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
      expect([tag, opened]).toEqual([tag, closed]);
    }
  }
});
