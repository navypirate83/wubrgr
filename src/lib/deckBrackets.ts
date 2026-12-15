/* =====================================================================
   COMMANDER POWER BRACKETS
   Commander decks can be marked with one of the five official Commander
   Brackets, a rough way to tell a group how strong a deck is before the
   game starts. The names and limits are Wizards of the Coast's update of
   14 December 2026:
     1 Exhibition: theme over power, winning isn't the point
     2 Battlecruiser: slower, big plays; about a precon's strength
     3 Clash: up to 3 Game Changers, no fast mana
     4 High-Power: up to 6 Game Changers, up to 3 fast mana
     5 Unlimited: no limits (the old Bracket 4 and 5 merged), cEDH included
   You choose the bracket yourself (the app doesn't work it out from the
   cards). A deck with none chosen is "not rated". Only Commander decks have
   brackets (not Oathbreaker, Duel Commander or the other formats).
   GAME CHANGERS (see gameChangers.ts) and FAST MANA set a floor: a deck with
   1 to 3 Game Changers is at least Bracket 3, 4 to 6 is at least Bracket 4,
   and 7 or more can only be Bracket 5. Any fast mana card means at least
   Bracket 4, and 4 or more fast mana cards means Bracket 5 only. A two-card
   combo (found by combos.ts) also means at least Bracket 4. A deck below
   its floor is shown at the floor automatically, without changing what was
   chosen. Decks saved earlier keep their number (the old 4 "Optimized" is now
   4 High-Power, the old 5 "cEDH" is now 5 Unlimited).
   Plain TypeScript with no React in it.
   ===================================================================== */

export type Bracket = { n: 1 | 2 | 3 | 4 | 5; name: string; about: string };

// The five brackets, weakest first
export const BRACKETS: Bracket[] = [
  { n: 1, name: 'Exhibition', about: 'Theme over power. No Game Changers, no two-card combos, no extra-turn plans.' },
  { n: 2, name: 'Battlecruiser', about: 'Slower, bigger plays. No Game Changers, no two-card combos, no extra-turn plans.' },
  { n: 3, name: 'Clash', about: 'Up to 3 Game Changers and no fast mana. No two-card combos, no extra-turn plans.' },
  { n: 4, name: 'High-Power', about: 'Up to 6 Game Changers, up to 3 of them fast mana. Combos and extra turns allowed.' },
  { n: 5, name: 'Unlimited', about: 'No limits. Competitive Commander (cEDH) belongs here.' },
];

// Does this format have brackets? (Only Commander does.)
export function hasBrackets(formatCode: string | undefined): boolean {
  return formatCode === 'commander';
}

// Anything saved that isn't a whole number from 1 to 5 means "not rated" (undefined)
export function cleanBracket(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5 ? value : undefined;
}

// A bracket's name ("Clash"), or "Not rated"
export function bracketName(n: number | undefined): string {
  return BRACKETS.find((b) => b.n === n)?.name ?? 'Not rated';
}

// How a bracket is written on screen: "Bracket 3 · Clash" (nothing for a deck that isn't rated)
export function bracketText(n: number | undefined): string {
  return cleanBracket(n) === undefined ? '' : `Bracket ${n} · ${bracketName(n)}`;
}

// Fingerprint pieces for the server sync: nothing for a deck that isn't rated, so
// decks saved before brackets existed keep the same fingerprint
export function bracketPart(n: unknown): number[] {
  const bracket = cleanBracket(n);
  return bracket === undefined ? [] : [bracket];
}

// How many Game Changers a deck holds (every copy counted; the sideboard doesn't count).
// "isGameChanger" says whether a card name is one.
export function countGameChangers(cards: { name: string; count?: number; zone?: string }[], isGameChanger: (name: string) => boolean): number {
  return cards.reduce((sum, card) => (card.zone !== 'side' && card.zone !== 'maybe' && isGameChanger(card.name) ? sum + (card.count ?? 1) : sum), 0);
}

// The "Permanent Fast Mana" cards (the 12 Wizards named on 14 December 2026), lowercase
const FAST_MANA = new Set([
  'ancient tomb', 'chrome mox', "gaea's cradle", 'gemstone caverns', 'grim monolith', "lion's eye diamond",
  'mana vault', "mishra's workshop", 'mox amber', 'mox diamond', 'mox opal', "serra's sanctum",
]);

// How many fast mana cards a deck holds (every copy counted; the sideboard and maybe board don't count)
export function countFastMana(cards: { name: string; count?: number; zone?: string }[]): number {
  return cards.reduce((sum, card) => (card.zone !== 'side' && card.zone !== 'maybe' && FAST_MANA.has(card.name.trim().toLowerCase()) ? sum + (card.count ?? 1) : sum), 0);
}

// The lowest bracket a deck may have: from its Game Changers (none: 1, one to three: 3, four to six: 4,
// seven or more: 5), its fast mana (none: no change, one to three: 4, four or more: 5) and its two-card
// combos (none: no change, any: 4)
export function lowestBracket(gameChangers: number, fastMana = 0, combos = 0): number {
  const fromChangers = gameChangers >= 7 ? 5 : gameChangers >= 4 ? 4 : gameChangers >= 1 ? 3 : 1;
  const fromFastMana = fastMana >= 4 ? 5 : fastMana >= 1 ? 4 : 1;
  const fromCombos = combos >= 1 ? 4 : 1;
  return Math.max(fromChangers, fromFastMana, fromCombos);
}

// May a deck with this many Game Changers be marked with this bracket?
export function bracketAllowed(n: number, gameChangers: number, fastMana = 0, combos = 0): boolean {
  return n >= lowestBracket(gameChangers, fastMana, combos) && n <= 5;
}

// The bracket a deck counts as: the one chosen, raised to the lowest allowed when it has
// Game Changers (a deck with some and none chosen counts as that lowest). undefined: not rated.
export function effectiveBracket(chosen: unknown, gameChangers: number, fastMana = 0, combos = 0): number | undefined {
  const bracket = cleanBracket(chosen);
  if (gameChangers === 0 && fastMana === 0 && combos === 0) return bracket;
  return Math.max(bracket ?? 0, lowestBracket(gameChangers, fastMana, combos));
}
