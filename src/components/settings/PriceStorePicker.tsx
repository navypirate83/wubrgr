/* =====================================================================
   THE PRICE STORE CHOICE: TCGplayer, Card Kingdom or Cardmarket
   Three choices in the shared segmented bar (Segmented.tsx), the chosen one filled in orange. Each has the store's
   little icon. The store picked is the one whose prices the binders show
   (see lib/prices.ts). Screen readers hear them as radio buttons.
   ===================================================================== */

import Segmented from '@/components/Segmented';
import { PRICE_STORES, type PriceStore } from '@/lib/prices';

// The stores' icons, bundled into the app ("require" hands back a number
// the app uses to find the picture)
const ICONS: Record<PriceStore, number> = {
  tcgplayer: require('../../../assets/images/stores/tcgplayer.png') as number,
  cardkingdom: require('../../../assets/images/stores/cardkingdom.png') as number,
  cardmarket: require('../../../assets/images/stores/cardmarket.png') as number,
};
// The same icons, for other screens that show a store's price (the card screen's price next to its set)
export { ICONS as STORE_ICONS };

export default function PriceStorePicker({ value, onChange }: {
  value: PriceStore;
  onChange: (store: PriceStore) => void;
}) {
  return (
    <Segmented
      stacked label="Price store" value={value} onChange={onChange}
      options={PRICE_STORES.map((store) => ({
        value: store.value, name: store.name, image: ICONS[store.value],
        label: `${store.name}, prices in ${store.currency === 'USD' ? 'US dollars' : 'euros'}`,
      }))}
    />
  );
}
