/* =====================================================================
   READING COMMANDER SPELLBOOK'S BIG COMBO FILE
   Commander Spellbook publishes every combo it knows in one huge file
   (json.commanderspellbook.com/variants.json.gz: 35 MB squeezed, over 800 MB
   unpacked). They ask apps that need lots of combos to use that file, once a
   day or so, instead of asking their website again and again.
   We only need the TWO-CARD combos (what Commander Brackets 1 to 3 forbid),
   which are a small part of it. So this file:
   - reads the big file piece by piece (a "stream"), cutting out one combo at
     a time, so it never has to hold all 800 MB in memory
   - keeps a combo only if it is exactly two cards that need nothing else, is
     checked (status OK) and isn't a spoiler (the same rule as utils/spellbook.js)
   - writes the small list we publish on the website (see
     scripts/combos/build-combos.mjs, which runs every day)
   Plain JavaScript with nothing but Node's own tools, so the daily job can
   use it without installing anything, and it can be tested alone.
   ===================================================================== */

import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

// Where the credit line sends people
export const SPELLBOOK_SITE = 'https://commanderspellbook.com/';

// The pieces of the file as text. The file is squeezed (gzip), but some downloads arrive already unpacked
// (the download tool does it by itself when the server says "gzip"), so the first bytes decide.
export async function* textPieces(source) {
  const decoder = new StringDecoder('utf8');
  const iterator = source[Symbol.asyncIterator]();
  const first = await iterator.next();
  if (first.done) return;
  const squeezed = first.value[0] === 0x1f && first.value[1] === 0x8b;
  // Put the first piece back in front of the rest
  async function* whole() {
    yield first.value;
    for (let next = await iterator.next(); !next.done; next = await iterator.next()) yield next.value;
  }
  const bytes = squeezed ? Readable.from(whole()).pipe(createGunzip()) : whole();
  for await (const piece of bytes) yield decoder.write(piece);
  const rest = decoder.end();
  if (rest) yield rest;
}

// Does this combo count? Exactly two cards, nothing else needed, checked, not a spoiler.
export function isTwoCardCombo(variant) {
  return Array.isArray(variant?.uses) && variant.uses.length === 2 && (variant.requires ?? []).length === 0
    && variant.status === 'OK' && variant.spoiler !== true;
}

// What we keep of one combo: its id, its two card names (A to Z), what it makes, how popular it is, and
// which of its cards must be the deck's COMMANDER (only listed when there is one)
export function slimCombo(variant) {
  const uses = variant.uses.map((use) => ({ name: String(use.card?.name ?? ''), commander: use.mustBeCommander === true }));
  uses.sort((a, b) => a.name.localeCompare(b.name));
  const out = {
    id: String(variant.id),
    cards: uses.map((use) => use.name),
    produces: (variant.produces ?? []).map((p) => String(p.feature?.name ?? '')).filter(Boolean).slice(0, 4),
    popularity: Number(variant.popularity) || 0,
  };
  const commanders = uses.filter((use) => use.commander).map((use) => use.name);
  if (commanders.length > 0) out.commander = commanders;
  return out;
}

// Reads the whole file (as pieces of bytes) and gives back { combos, total, sourceTimestamp, sourceVersion }:
// the two-card combos, how many records the file held, and the stamps at its top.
export async function readTwoCardCombos(source) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  // The text of the combo being read, or null between combos
  let current = null;
  let total = 0;
  let sourceTimestamp = null;
  let sourceVersion = null;
  let head = '';
  const combos = [];

  // One finished combo
  function finish(text) {
    let variant;
    try { variant = JSON.parse(text); } catch { return; }
    // (Other kinds of record in the file have no list of cards: they aren't combos)
    if (!Array.isArray(variant?.uses)) return;
    total += 1;
    if (isTwoCardCombo(variant)) combos.push(slimCombo(variant));
  }

  for await (const piece of textPieces(source)) {
    // The version and time stamps are in the first few lines
    if (head.length < 4000) {
      head += piece;
      sourceTimestamp ??= /"timestamp"\s*:\s*"([^"]+)"/.exec(head)?.[1] ?? null;
      sourceVersion ??= /"version"\s*:\s*"([^"]+)"/.exec(head)?.[1] ?? null;
    }
    // Walk through the text, keeping track of how deep in {} and [] we are. A combo is an object at depth 3:
    // the file is { "variants": [ { ...a combo... }, ... ] }. Anything inside quotes is skipped, including a { or } in a name.
    let start = current === null ? -1 : 0;
    for (let i = 0; i < piece.length; i++) {
      const c = piece[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') inString = false;
        continue;
      }
      if (c === '"') { inString = true; continue; }
      if (c === '{' || c === '[') {
        depth += 1;
        if (c === '{' && depth === 3) { current = ''; start = i; }
      } else if (c === '}' || c === ']') {
        if (c === '}' && depth === 3 && current !== null) {
          finish(current + piece.slice(start, i + 1));
          current = null;
          start = -1;
        }
        depth -= 1;
      }
    }
    // A combo that carries on into the next piece
    if (current !== null && start !== -1) current += piece.slice(start);
  }
  return { combos, total, sourceTimestamp, sourceVersion };
}

// The finished list as we publish it: the combos plus where they came from and when
export function publishedList({ combos, sourceTimestamp, sourceVersion }, madeAt = new Date()) {
  return {
    source: 'Commander Spellbook',
    link: SPELLBOOK_SITE,
    madeAt: madeAt.toISOString(),
    sourceTimestamp,
    sourceVersion,
    count: combos.length,
    combos,
  };
}

// Is a list we just read good enough to publish? (A broken or changed file must never replace a good list.)
export function looksRight(list, minimum = 1000) {
  return Array.isArray(list?.combos) && list.combos.length >= minimum
    && list.combos.every((combo) => typeof combo.id === 'string' && Array.isArray(combo.cards) && combo.cards.length === 2 && combo.cards.every((name) => name !== ''));
}
