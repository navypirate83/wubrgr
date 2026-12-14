/* =====================================================================
   THE PEOPLE | HEALTH SWITCH (top of both Admin pages)
   The shared segmented bar (Segmented.tsx) with two choices; the page
   you are on is filled in orange. Tapping the other one swaps to that
   page without going back through Settings. It REPLACES the page instead
   of piling a new one on top, so the Back arrow still goes to Settings,
   the way it did before.
   ===================================================================== */

import { router } from 'expo-router';
import Segmented from '@/components/Segmented';

// Where each page lives
const HREF = { people: '/admin', health: '/health' } as const;

export default function AdminSwitch({ page }: { page: 'people' | 'health' }) {
  return (
    <Segmented
      surface label="Admin page" value={page}
      onChange={(next) => { if (next !== page) router.replace(HREF[next] as never); }}
      options={[
        { value: 'people', name: 'People', icon: 'people-outline' },
        { value: 'health', name: 'Health', icon: 'pulse-outline' },
      ]}
    />
  );
}
