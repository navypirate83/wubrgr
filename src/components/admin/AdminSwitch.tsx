/* =====================================================================
   THE PEOPLE | HEALTH | GATEKEEPER SWITCH (top of those Admin pages)
   The shared segmented bar (Segmented.tsx) with three choices; the page
   you are on is filled in orange. Tapping another one swaps to that
   page without going back through Settings. It REPLACES the page instead
   of piling a new one on top, so the Back arrow still goes to Settings,
   the way it did before.
   ===================================================================== */

import { router } from 'expo-router';
import Segmented from '@/components/Segmented';

// Where each page lives
const HREF = { people: '/admin', health: '/health', gatekeeper: '/gatekeeper' } as const;

export default function AdminSwitch({ page }: { page: 'people' | 'health' | 'gatekeeper' }) {
  return (
    <Segmented
      surface label="Admin page" value={page}
      onChange={(next) => { if (next !== page) router.replace(HREF[next] as never); }}
      options={[
        { value: 'people', name: 'People' },
        { value: 'health', name: 'Health' },
        { value: 'gatekeeper', name: 'Gatekeeper' },
      ]}
    />
  );
}
