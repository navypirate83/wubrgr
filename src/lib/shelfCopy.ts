/* =====================================================================
   NAMING A COPY (shared by the Binders, Lists and Decks pages)
   Copy makes a new binder, list or deck, so it needs a name that no other
   one on the shelf has. The rule is the same for all three: its own name
   with a number added, like "Black (1)", or "(2)" if that is taken too,
   and so on. A name that already ends in "(3)" counts up from its plain
   name. The name is cut short, if need be, to make room for the number.
   Plain TypeScript with no React in it.
   ===================================================================== */

// "taken" is every name already on the shelf (any capitals); "limit" is the most characters a name may have
export function freeCopyName(name: string, taken: Iterable<string>, limit: number): string {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  const start = name.slice(0, limit);
  if (!used.has(start.toLowerCase())) return start;
  const plain = start.replace(/\s*\(\d+\)$/, '');
  for (let number = 1; ; number++) {
    const ending = ` (${number})`;
    const candidate = plain.slice(0, limit - ending.length).trimEnd() + ending;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}
