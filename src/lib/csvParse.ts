/* =====================================================================
   READING THE TEXT OF A .CSV FILE (plain TypeScript, no imports)
   Kept in its own small file so the deck-list reader and its tests can
   use it without pulling in the rest of the app.
   ===================================================================== */

// Split the text of a .csv file into rows, and each row into its values.
// It goes one character at a time, so it can tell a comma or line break
// INSIDE quote marks (part of a value) from one between values.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  // Skip the invisible "byte order mark" some programs put at the start
  const start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }   // "" is one quote mark
      else if (char === '"') quoted = false;                            // the closing quote mark
      else value += char;
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(value); value = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;                   // a Windows line break
      row.push(value); value = '';
      rows.push(row); row = [];
    } else {
      value += char;
    }
  }
  // The last row, if the file doesn't end with a line break
  if (value || row.length) { row.push(value); rows.push(row); }
  // Leave out blank lines
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}
