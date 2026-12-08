/* =====================================================================
   WHICH PRICE STORE IS BEING SHOWN
   Normally prices come from the store picked in Settings. A shared page
   lets the visitor look at another store's prices without changing their
   own settings. It does that with a "context": a value a screen hands down
   to everything drawn inside it, without passing it piece by piece.
   - PriceStoreChoice: the shared page wraps its cards in this
   - useShownSettings(): the settings, with that store swapped in (if any)
   ===================================================================== */

import { createContext, useContext } from 'react';
import { useSettings } from '@/hooks/useSettings';
import type { PriceStore } from '@/lib/prices';

// null = nobody chose another store, so use the one in Settings
export const PriceStoreChoice = createContext<PriceStore | null>(null);

// The settings as the screen should show them
export function useShownSettings() {
  const settings = useSettings();
  const choice = useContext(PriceStoreChoice);
  return choice ? { ...settings, priceStore: choice } : settings;
}
