/* =====================================================================
   THE THEME CHOICE: Dark, System or Light
   Three choices side by side in the shared segmented bar (Segmented.tsx),
   the chosen one filled in orange. "System" follows the device's own
   light/dark setting.
   ===================================================================== */

import Segmented from '@/components/Segmented';
import type { ThemeChoice } from '@/lib/theme';

export default function ThemeChoicePicker({ value, onChange }: {
  value: ThemeChoice;
  onChange: (choice: ThemeChoice) => void;
}) {
  return (
    <Segmented
      label="Theme" value={value} onChange={onChange}
      options={[
        { value: 'dark', name: 'Dark', icon: 'moon' },
        { value: 'system', name: 'System', icon: 'phone-portrait-outline' },
        { value: 'light', name: 'Light', icon: 'sunny' },
      ]}
    />
  );
}
