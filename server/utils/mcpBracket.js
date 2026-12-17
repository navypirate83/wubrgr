/* =====================================================================
   A COMMANDER DECK'S POWER BRACKET (for the chat door's check_deck_bracket)
   The same rule as the app (src/lib/deckBrackets.ts): the bracket you chose,
   raised to the lowest allowed by the deck's cards. Game Changers: 1 to 3 mean
   at least Bracket 3, 4 to 6 at least 4, 7 or more only 5. Fast mana: 1 to 3
   mean at least 4, 4 or more only 5. Any two-card combo means at least 4. The
   sideboard and maybe board don't count. A test checks these match the app's.
   Plain JavaScript with no database, so it can be tested alone.
   ===================================================================== */

export const BRACKET_NAMES = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' };

// The "Permanent Fast Mana" cards (the 12 Wizards named on 14 December 2026), lowercase
export const FAST_MANA = new Set([
  'ancient tomb', 'chrome mox', "gaea's cradle", 'gemstone caverns', 'grim monolith', "lion's eye diamond",
  'mana vault', "mishra's workshop", 'mox amber', 'mox diamond', 'mox opal', "serra's sanctum",
]);

// Does this card count in the deck? (not the sideboard or maybe board)
const inDeck = (card) => card.zone !== 'side' && card.zone !== 'maybe';

// The cards of the deck for which "test" says yes, with their number of copies
function matching(cards, test) {
  const found = cards.filter((card) => inDeck(card) && test(card.name));
  return { total: found.reduce((sum, card) => sum + (card.count ?? 1), 0), names: found.map((card) => (card.count > 1 ? `${card.count}x ${card.name}` : card.name)) };
}

export function lowestBracket(gameChangers, fastMana = 0, combos = 0) {
  const fromChangers = gameChangers >= 7 ? 5 : gameChangers >= 4 ? 4 : gameChangers >= 1 ? 3 : 1;
  const fromFastMana = fastMana >= 4 ? 5 : fastMana >= 1 ? 4 : 1;
  const fromCombos = combos >= 1 ? 4 : 1;
  return Math.max(fromChangers, fromFastMana, fromCombos);
}

// Work out the bracket. "chosen" is what the person picked (or null), "combos" the number of two-card combos.
export function bracketOf({ cards, chosen, isGameChanger, combos }) {
  const gameChangers = matching(cards, isGameChanger);
  const fastMana = matching(cards, (name) => FAST_MANA.has(String(name).trim().toLowerCase()));
  const picked = Number.isInteger(chosen) && chosen >= 1 && chosen <= 5 ? chosen : null;
  const forced = gameChangers.total > 0 || fastMana.total > 0 || combos > 0;
  const lowest = lowestBracket(gameChangers.total, fastMana.total, combos);
  const counts = forced ? Math.max(picked ?? 0, lowest) : picked;
  return { picked, lowest: forced ? lowest : null, counts, gameChangers, fastMana, combos };
}

// The answer as text
export function bracketAnswer(deckName, result, { comboLines = [], combosChecked = true, credit = '' } = {}) {
  const label = (n) => `Bracket ${n} (${BRACKET_NAMES[n]})`;
  const lines = [`${deckName}: ${result.counts === null ? 'not rated' : label(result.counts)}.`];
  lines.push(`Chosen in the app: ${result.picked === null ? 'not rated' : label(result.picked)}.`);
  if (result.lowest === null) {
    lines.push('Nothing in the cards forces a minimum, so the choice is yours (Brackets 1 to 3 also allow no extra-turn plans, which this check does not look for).');
  } else {
    lines.push(`Lowest it can be: ${label(result.lowest)}, because:`);
    const { gameChangers, fastMana, combos } = result;
    if (gameChangers.total > 0) lines.push(`- ${gameChangers.total} Game Changer${gameChangers.total === 1 ? '' : 's'}: ${gameChangers.names.join(', ')}`);
    if (fastMana.total > 0) lines.push(`- ${fastMana.total} fast mana: ${fastMana.names.join(', ')}`);
    if (combos > 0) lines.push(`- ${combos} two-card combo${combos === 1 ? '' : 's'}`, ...comboLines);
    if (result.picked !== null && result.picked < result.lowest) lines.push(`The chosen bracket is below that, so the app shows it as ${label(result.counts)}.`);
  }
  if (!combosChecked) lines.push('Two-card combos were not checked (the combo check is switched off in your Settings, or the list has not loaded), so the real minimum could be higher.');
  if (comboLines.length > 0 && credit) lines.push('', credit);
  return lines.join('\n');
}
