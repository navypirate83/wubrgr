/* =====================================================================
   THE PRICES OF A BINDER'S CARDS
   Looks up what each card in a binder costs at the store chosen in
   Settings (the "price store" and which of its prices), and adds them up.
   - The prices remembered from last time are shown straight away (see
     lib/priceMemory.ts), so a binder opens already priced and in order.
   - New ones are then downloaded: the cards' details from Scryfall in big
     batches, and the daily price files, one per set (lib/prices.ts). They
     are saved quietly and show the next time the screen is opened. A card
     with no remembered price is filled in as soon as it arrives.
   - Each card has two prices: the price of ONE copy (the foil price for a
     foil copy), which the list shows and "Price" sorting uses, and that
     times how many copies you have, which is what the total adds up. A card
     the store has no price for counts as nothing in the total (and shows a
     dash).
   Gives back: each card's prices by its spot, the total, which
   currency it's in, and whether prices are still loading. It also gives
   back the cards' details themselves (colors, type, rarity...), because
   sorting a binder by those needs the same lookup (see lib/binderSort.ts).
   ===================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useSettings } from '@/hooks/useSettings';
import { cardCount } from '@/lib/binderStorage';
import { finishOf } from '@/lib/cardDetails';
import { fillPriceView, newPriceView } from '@/lib/priceMemory';
import { keepPrices } from '@/lib/priceSaving';
import { copyPrice, loadPriceBook, pickedPrice, type PriceBook, type PriceStore } from '@/lib/prices';
import { loadPrintings } from '@/lib/scryfall';
import type { ScryfallCard } from '@/lib/scryfall';
import type { CardEntry } from '@/components/binder/CardList';

export type BinderPrices = {
  // Each card's price for all its copies, by spot (null = no price)
  byKey: Map<string, number | null>;
  // Each card's price for ONE copy (the foil price for a foil), by spot (null = no price).
  // The list shows this, and "Price" sorting goes by it, so a card you own three of isn't ranked
  // as if it were three times as expensive.
  eachByKey: Map<string, number | null>;
  // Everything added up (null until there are some prices to add)
  total: number | null;
  currency: 'USD' | 'EUR';
  // Which of the saved prices is showing, and the price files looked at
  slot: number;
  book: PriceBook | undefined;
  // Still waiting for the first prices?
  loading: boolean;
  // Couldn't get any prices?
  failed: boolean;
  // The cards' details by "set/number" in lowercase (undefined until there are some)
  printings: Map<string, ScryfallCard> | undefined;
  // Only what has just been downloaded, never the remembered copy. Used where the price must be
  // today's, like writing down what a card cost when it was added.
  fresh: { printings: Map<string, ScryfallCard>; book: PriceBook } | undefined;
};

// How long the looked-up card details are kept before asking again
const KEEP_MS = 60 * 60 * 1000;

// ("storeChoice" looks at another store than the one in Settings: the shared page uses it)
export function useBinderPrices(entries: CardEntry[], storeChoice?: PriceStore | null): BinderPrices {
  const settings = useSettings();
  const { store, kind, slot, currency } = pickedPrice(storeChoice ? { ...settings, priceStore: storeChoice } : settings);

  // The printings to look up: each set and number once, in a steady order
  // (so the same cards give the same lookup, and it's kept)
  const wanted = useMemo(() => {
    const seen = new Set<string>();
    for (const { card } of entries) seen.add(`${card.set.toLowerCase()}/${card.number}`);
    return [...seen].sort().map((id) => {
      const slash = id.indexOf('/');
      return { set: id.slice(0, slash), number: id.slice(slash + 1) };
    });
  }, [entries]);
  const signature = wanted.map((w) => `${w.set}/${w.number}`).join('|');

  // The cards' details (with their prices at TCGplayer and Cardmarket)
  const printings = useQuery({
    queryKey: ['binder-printings', signature],
    queryFn: () => loadPrintings(wanted),
    enabled: wanted.length > 0,
    staleTime: KEEP_MS,
  });

  // The price files for the sets these cards are from
  const sets = useMemo(() => [...new Set(wanted.map((w) => w.set))].sort(), [wanted]);
  const files = useQuery({
    queryKey: ['price-files', sets.join('|')],
    queryFn: () => loadPriceBook(sets),
    enabled: sets.length > 0,
    staleTime: KEEP_MS,
  });

  // Counts the visits to this screen. Each visit starts a new "view", so it takes the newest
  // remembered prices; during a visit the view holds on to what it has.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => { setVisit((n) => n + 1); }, []));
  const view = useMemo(() => newPriceView(), [visit]);   // eslint-disable-line react-hooks/exhaustive-deps

  // When a download arrives, remember it, then draw again so any card that was missing gets filled in
  const [arrived, setArrived] = useState(0);
  useEffect(() => {
    if (!printings.data || !files.data) return;
    keepPrices(printings.data, files.data);
    setArrived((n) => n + 1);
  }, [printings.data, files.data]);

  // What this screen shows for these cards. (A copy, so screens notice when it changes.)
  const shown = useMemo(() => {
    const keys = signature ? signature.split('|') : [];
    fillPriceView(view, keys);
    const found = new Map<string, ScryfallCard>();
    for (const key of keys) {
      const print = view.printings.get(key);
      if (print) found.set(key, print);
    }
    return { printings: found, book: new Map(view.book) };
  }, [view, signature, arrived]);

  const fresh = useMemo(() => (printings.data && files.data ? { printings: printings.data, book: files.data } : undefined),
    [printings.data, files.data]);
  // Is there anything at all to show yet?
  const known = shown.printings.size > 0 || !!fresh;
  const loading = wanted.length > 0 && !known && (printings.isLoading || files.isLoading);
  const failed = printings.isError && !known;

  return useMemo(() => {
    const byKey = new Map<string, number | null>();
    const eachByKey = new Map<string, number | null>();
    let total = 0;
    if (known) {
      for (const { key, card } of entries) {
        const print = shown.printings.get(`${card.set}/${card.number}`.toLowerCase());
        // A card still on its way gets no entry at all (a card with no price gets an entry of null)
        if (!print && !fresh) continue;
        const each = print ? copyPrice(store, kind, print, finishOf(card), shown.book) : null;
        const line = each === null ? null : Math.round(each * cardCount(card) * 100) / 100;
        byKey.set(key, line);
        // The price of a single copy, kept to the cent
        eachByKey.set(key, each === null ? null : Math.round(each * 100) / 100);
        if (line !== null) total += line;
      }
    }
    return {
      byKey, eachByKey, total: known ? Math.round(total * 100) / 100 : null, currency, slot,
      book: known ? shown.book : undefined, loading, failed,
      printings: known ? shown.printings : undefined, fresh,
    };
  }, [entries, shown, fresh, known, store, kind, slot, currency, loading, failed]);
}
