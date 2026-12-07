/* =====================================================================
   THE ADD-CARDS BUTTON (inside an opened binder or list)
   The red "+" (see components/RoundAddButton.tsx), set up for adding
   cards. Tapping it opens the Card Finder aimed at this binder or list;
   the screen decides where the card goes.
   ===================================================================== */

import RoundAddButton from '@/components/RoundAddButton';

export default function AddCardsButton({ onPress }: { onPress: () => void }) {
  return <RoundAddButton label="Add cards" hint="Opens the Card Finder to pick a card to add" onPress={onPress} />;
}
