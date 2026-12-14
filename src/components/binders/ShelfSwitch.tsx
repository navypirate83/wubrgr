/* =====================================================================
   BINDERS, LISTS OR DECKS: THE SWITCH IN THE HEADER
   Three small picture buttons side by side in the header, beside the
   title: an open binder (your binders), a spiral notebook (your lists)
   and a Commander deck box (your decks). They're in the header of the
   shelf's three main pages AND of an opened binder or list, so you can
   always jump between the parts of the shelf.
   - The button for the part you're in has an orange outline. On that
     part's main page it can't be pressed (you're already there). Inside a
     binder or list, pressing it goes up to that part's main page.
   - The other buttons go to the last place you were in that part (the
     list you had open, say), or its main page if there isn't one: see
     lib/shelfMemory.ts. The page you switch away from stays underneath,
     so Back finds it as you left it (see lib/navHistory.ts).
   Accounts with the PRISM right (and admins) get a fourth button, with the
   PRISM prism picture (it keeps its own colors). Everyone else never sees it.
   When the side menu is showing it already has Binders, Lists and Decks,
   so this switch hides itself.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Image } from 'expo-image';
import { useColors } from '@/hooks/useTheme';
import { useMenuStyle } from '@/hooks/useMenuStyle';
import { useAccount } from '@/hooks/useAccount';
import { sectionHref, shelfRootHref } from '@/lib/shelfMemory';

// The pages, each with its picture (one of the app's own line drawings)
// and its address
const PAGES = {
  binders: { name: 'Binders', picture: require('../../../assets/images/binder-outline.svg') as number, to: '/binders' },
  lists: { name: 'Lists', picture: require('../../../assets/images/notebook-outline.svg') as number, to: '/binders/lists' },
  decks: { name: 'Decks', picture: require('../../../assets/images/deckbox-outline.svg') as number, to: '/binders/decks' },
  // Only for accounts with the PRISM right: its picture is in full color, so it isn't tinted
  prism: { name: 'PRISM', picture: require('../../../assets/images/prism-icon.png') as number, to: '/binders/prism' },
} as const;

type Page = keyof typeof PAGES;

export default function ShelfSwitch({ current }: { current: Page }) {
  const colors = useColors();
  // Does this account have the PRISM right? Without it there's no PRISM button
  const { hasPrism } = useAccount();
  // With the side menu showing there's nothing to switch with here
  const hasSideMenu = useMenuStyle() !== 'none';
  // Are we on the main page of the current part (not inside a binder or list)?
  const pathname = usePathname().replace(/\/+$/, '');
  const atMain = pathname === PAGES[current].to;
  if (hasSideMenu) return null;

  return (
    <View style={styles.row}>
      {(Object.keys(PAGES) as Page[]).filter((page) => page !== 'prism' || hasPrism).map((page) => {
        const here = page === current;
        // Your own part: up to its main page (nothing to do if you're there)
        const stuck = here && atMain;
        return (
          <Pressable
            key={page}
            accessibilityRole="button"
            accessibilityLabel={stuck ? `${PAGES[page].name} (showing)`
              : here ? `Go to the main ${PAGES[page].name.toLowerCase()} page`
                : `Show your ${PAGES[page].name.toLowerCase()}`}
            accessibilityState={{ disabled: stuck, selected: here }}
            disabled={stuck}
            onPress={() => {
              // (On a deck's stats screen, "up" is the deck you came from)
              router.navigate((here ? (shelfRootHref(pathname) ?? PAGES[page].to) : sectionHref(page)) as never);
            }}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: colors.surface, borderColor: here ? colors.accent : colors.border },
              here && styles.here,
              pressed && styles.pressed,
            ]}
          >
            {/* The line drawing, in the theme's text color */}
            <Image source={PAGES[page].picture} style={page === 'prism' ? styles.prismPicture : styles.picture} contentFit="contain"
                   tintColor={page === 'prism' ? undefined : colors.text} />
          </Pressable>
        );
      })}
    </View>
  );
}

// The switch's look: small buttons in a row; your own part has an orange
// outline (a little thicker). A little room before the buttons to its right.
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 2 },
  button: { width: 34, height: 30, borderRadius: ROUND.small, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  here: { borderWidth: 2 },
  pressed: { opacity: 0.6 },
  picture: { width: 22, height: 18 },
  prismPicture: { width: 22, height: 22, borderRadius: ROUND.tiny },
});
