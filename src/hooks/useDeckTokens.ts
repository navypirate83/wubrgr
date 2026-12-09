/* =====================================================================
   THE TOKENS A DECK NEEDS (the lookups)
   For the Deck stats screen. Asks Scryfall, step by step:
   1. for the full card of every card in the deck (the full card, because
      it says which tokens Scryfall links to it; the trimmed copy our own
      server keeps leaves that out),
   2. for the token cards those cards make, any plain token with no link
      (Treasure...), a token described in a card's text, and the cards a card
      like Garth One-Eye may copy.
   Then lib/deckTokens.ts builds the list. Both steps are remembered for an
   hour (TanStack Query), so coming back to the screen is instant.
   ===================================================================== */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadCardsAsked, newestToken, type ScryfallCard } from '@/lib/scryfall';
import { buildTokenList, lookupsFor, type TokenList, type TokensFound } from '@/lib/deckTokens';

// How long the answers are kept before asking again
const KEEP_MS = 60 * 60 * 1000;

export type DeckTokens = {
  // The list (undefined until the lookups are done)
  list: TokenList | undefined;
  // Still looking?
  loading: boolean;
  // Couldn't look them up (no connection, or Scryfall had a problem)?
  failed: boolean;
};

// "cards" are the deck's cards (each name once); "mergeSame" shows a token several cards make on one row
export function useDeckTokens(cards: { name: string; set: string; number: string }[], mergeSame: boolean): DeckTokens {
  // Each card name once, with the printing the deck has
  const wanted = useMemo(() => {
    const byName = new Map<string, { name: string; set: string; number: string }>();
    for (const card of cards) if (!byName.has(card.name)) byName.set(card.name, card);
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [cards]);
  const signature = wanted.map((card) => `${card.set}/${card.number}`.toLowerCase()).join('|');

  // Step 1: the full cards
  const full = useQuery({
    queryKey: ['deck-full-cards', signature],
    enabled: wanted.length > 0,
    staleTime: KEEP_MS,
    queryFn: async () => {
      const answers = await loadCardsAsked(wanted.map((card) => ({ set: card.set, collector_number: card.number })));
      const found: { name: string; print: ScryfallCard }[] = [];
      wanted.forEach((card, index) => { const print = answers[index]; if (print) found.push({ name: card.name, print }); });
      return found;
    },
  });

  // What those cards need looked up
  const needs = useMemo(() => (full.data ? lookupsFor(full.data) : undefined), [full.data]);
  const needSignature = needs ? [...needs.ids, ...needs.searches.keys(), ...needs.names].sort().join('|') : '';

  // Step 2: the tokens (and the cards a card may copy)
  const lookups = useQuery({
    queryKey: ['deck-token-lookups', needSignature],
    enabled: !!needs,
    staleTime: KEEP_MS,
    queryFn: async (): Promise<TokensFound> => {
      const byId = new Map<string, ScryfallCard>();
      const newest = new Map<string, ScryfallCard | null>();
      const cardsByName = new Map<string, ScryfallCard>();
      if (!needs) return { byId, newest, cards: cardsByName };
      if (needs.ids.length > 0) {
        const answers = await loadCardsAsked(needs.ids.map((id) => ({ id })));
        needs.ids.forEach((id, index) => { const token = answers[index]; if (token) byId.set(id, token); });
      }
      // One search each, one after another (Scryfall asks to go gently)
      for (const [key, search] of needs.searches) newest.set(key, await newestToken(search));
      if (needs.names.length > 0) {
        const answers = await loadCardsAsked(needs.names.map((name) => ({ name })));
        needs.names.forEach((name, index) => { const card = answers[index]; if (card) cardsByName.set(name.toLowerCase(), card); });
      }
      return { byId, newest, cards: cardsByName };
    },
  });

  // The list, made again when the switch changes (no new lookups needed for that)
  const list = useMemo(
    () => (full.data && lookups.data ? buildTokenList(full.data, lookups.data, mergeSame) : undefined),
    [full.data, lookups.data, mergeSame],
  );
  const failed = (full.isError || lookups.isError) && !list;
  const loading = wanted.length > 0 && !list && !failed;
  return { list, loading, failed };
}
