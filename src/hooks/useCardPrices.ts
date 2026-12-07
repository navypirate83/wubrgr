/* =====================================================================
   THE PRICES OF ONE CARD
   The same idea as useBinderPrices.ts, for a screen showing a single
   printing: the price remembered from last time shows at once, a new one
   is downloaded and remembered, and it shows the next time the card is
   opened.
   ===================================================================== */

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { rememberedPrinting } from '@/lib/priceMemory';
import { keepPrices } from '@/lib/priceSaving';
import { loadPriceBook, type PriceBook } from '@/lib/prices';
import type { ScryfallCard } from '@/lib/scryfall';

// set and number say which printing; "downloaded" is its card details, once they have arrived
export function useCardPrices(set: string, number: string, downloaded: ScryfallCard | undefined): {
  print: ScryfallCard | undefined;   // the card details to work the price out from
  book: PriceBook | undefined;       // its line from the price file (undefined while there is nothing yet)
} {
  const key = `${set}/${number}`.toLowerCase();
  // This set's price file
  const file = useQuery({
    queryKey: ['price-files', set.toLowerCase()],
    queryFn: () => loadPriceBook([set]),
    staleTime: 60 * 60 * 1000,
    enabled: !!set && !!number,
  });
  // What was remembered when this card was opened (looked up once per card, so it doesn't change while shown)
  const saved = useMemo(() => rememberedPrinting(key), [key]);

  // Remember what arrives, for next time. (Only when the details really belong to this printing.)
  useEffect(() => {
    if (!downloaded || !file.data) return;
    if (`${downloaded.set}/${downloaded.collector_number}`.toLowerCase() !== key) return;
    keepPrices([[key, downloaded]], file.data);
  }, [key, downloaded, file.data]);

  const savedBook = useMemo(() => (saved?.entry ? new Map([[saved.print.id, saved.entry]]) : undefined), [saved]);
  return { print: saved?.print ?? downloaded, book: savedBook ?? file.data };
}
