/* =====================================================================
   A DECK'S TWO-CARD COMBOS, FOR A SCREEN
   Asks the server (see lib/combos.ts) which two-card combos a Commander
   deck has, and keeps the answer for the deck's current cards. Used by the
   Power bracket window (asks when the window opens) and by the Deck stats
   screen (asks when the screen opens). The server remembers each deck's
   answer for a few hours, so the second screen costs no extra request.
   It only asks when all of these are true:
     - "eligible": it's a Commander deck (the only kind with brackets)
     - "active": the screen that shows it is open
     - the Settings switch "Check decks for combos" is on
     - there is a WUBRG'r account (the server does the asking)
   ===================================================================== */

import { useEffect, useState } from 'react';
import { useSettings } from '@/hooks/useSettings';
import { isServerSignedIn } from '@/lib/session';
import { fetchCombos, type Combo } from '@/lib/combos';
import { comboRequest } from '@/lib/comboRequest';

// The answer: checking, failed, or the combos found (and which cards it was for)
export type ComboState = { key: string; status: 'checking' | 'failed' | 'done'; combos: Combo[] };

export function useDeckCombos(cards: { name: string; zone?: string }[] | undefined, eligible: boolean, active: boolean) {
  const settings = useSettings();
  // Is the check on for this deck? (A Commander deck, the switch on, and an account.)
  const on = eligible && !!cards && settings.comboCheck && isServerSignedIn();
  // What was sent about the deck (when it changes, the old answer no longer fits)
  const key = cards ? JSON.stringify(comboRequest(cards)) : '';
  const [state, setState] = useState<ComboState | null>(null);
  // "Try again" adds one to this, which asks once more
  const [tries, setTries] = useState(0);
  useEffect(() => {
    // Only ask when it's wanted, and this deck's answer isn't already here (or on its way)
    if (!active || !on || !cards || (state && state.key === key && state.status !== 'failed' && tries === 0)) return;
    let stale = false;
    setState({ key, status: 'checking', combos: [] });
    fetchCombos(cards)
      .then((combos) => { if (!stale) setState({ key, status: 'done', combos }); })
      .catch(() => { if (!stale) setState({ key, status: 'failed', combos: [] }); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, on, key, tries]);
  // The answer for the deck as it is now (null until asked, or when the check is off)
  const current = on && state && state.key === key ? state : null;
  return {
    on,
    // Is the switch the only thing keeping the check off? (So a screen can offer "turn it on in Settings".)
    switchOff: eligible && !!cards && !settings.comboCheck && isServerSignedIn(),
    state: current,
    // How many two-card combos were found (0 until known)
    count: current?.status === 'done' ? current.combos.length : 0,
    retry: () => setTries((n) => n + 1),
  };
}
