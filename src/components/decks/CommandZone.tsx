/* =====================================================================
   THE COMMAND ZONE (at the top of a deck, for formats that have one)
   A heading and one or two spots for the cards a deck keeps outside its
   main deck: a commander (and, only if its abilities call for it, a
   partner or a Background), or an Oathbreaker and its signature spell
   (see lib/deckZones.ts for which cards each takes).
   - A spot with a card shows a large picture with the thin line under it (set symbol in the rarity
     colour, set code and number, price: the same as under a Grid picture). Beside the picture, and
     as tall as it: the name, the role and casting cost, the card's type and its rules text (no
     flavor text; it scrolls if longer), and at the bottom "Change" (pick another card for the spot)
     and "Move to deck" (the card goes back into the main deck). Tap the card for its window.
   - An empty spot is a dashed outline that says what it needs; tap it to
     choose a card. (The signature spell waits for an Oathbreaker.)
   The deck screen opens the search window and does the changing.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useColors } from '@/hooks/useTheme';
import ManaCost from '@/components/lists/ManaCost';
import SymbolText from '@/components/SymbolText';
import FoilFrame from '@/components/binder/FoilFrame';
import { TileInfo, type CardEntry } from '@/components/binder/CardList';
import { useBinderPrices } from '@/hooks/useBinderPrices';
import MissingOutline from './MissingOutline';
import BannedSlash from './BannedSlash';
import GameChangerBadge from './GameChangerBadge';
import { commandCard, type Deck, type DeckCard } from '@/lib/deckStorage';
import { deckFormat } from '@/lib/deckFormats';
import { secondSpotShows, slotHint, slotName } from '@/lib/deckZones';
import { pictureSource } from '@/lib/http';
import { loadRulesText, loadSetIcons } from '@/lib/scryfall';

// How big a card's picture is in a filled spot: tall enough to fill the box (which kept the height it had when
// the buttons sat under a smaller picture), and as wide as a card's shape makes it (54 by 76)
const PICTURE_HEIGHT = 148;
const PICTURE_WIDTH = Math.round((PICTURE_HEIGHT * 54) / 76);
// The dashed outline in an empty spot stays smaller
const EMPTY_HEIGHT = 115;
const EMPTY_WIDTH = Math.round((EMPTY_HEIGHT * 54) / 76);

type Props = {
  deck: Deck;
  onChoose: (slot: 0 | 1) => void;          // an empty spot (or "Change") was tapped
  onOpenCard: (index: number) => void;      // a spot's card was tapped: its window
  onMoveToDeck: (slot: 0 | 1) => void;      // "Move to deck"
  missing?: (card: DeckCard) => false | 'card' | 'printing';   // not in your binders (solid red border) or not that printing (dashed)
  banned?: (name: string) => boolean;       // is this card banned in the format? (black "BANNED" slash)
  gameChanger?: (name: string) => boolean;  // is this card a Game Changer? (yellow border)
};

export default function CommandZone({ deck, onChoose, onOpenCard, onMoveToDeck, missing, banned, gameChanger }: Props) {
  const colors = useColors();
  const format = deckFormat(deck.format);
  // What the command zone's cards cost today, and their sets' symbols, for the line under each picture
  // (worked out here, so it doesn't matter which list the deck is showing)
  const entries = useMemo<CardEntry[]>(
    () => ([0, 1] as const).flatMap((slot) => {
      const card = commandCard(deck, slot);
      return card ? [{ key: String(slot), card }] : [];
    }),
    [deck],
  );
  const prices = useBinderPrices(entries);
  const setIcons = useQuery({ queryKey: ['set-icons'], queryFn: loadSetIcons });
  if (!format.command) return null;
  const first = commandCard(deck, 0);
  const slots: (0 | 1)[] = secondSpotShows(format, first) ? [0, 1] : [0];
  const filled = slots.filter((slot) => commandCard(deck, slot)).length;

  return (
    <View style={styles.wrap}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: colors.muted }]}>COMMAND ZONE</Text>
        <Text style={[styles.title, { color: colors.muted }]}>{filled} of {slots.length}</Text>
      </View>
      <View style={styles.slots}>
        {slots.map((slot) => {
          const card = commandCard(deck, slot);
          const name = slotName(format, slot, first);
          // Waiting for something else first (the signature spell needs an Oathbreaker)
          if (!card) {
            return (
              <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${name}, empty. ${slotHint(format, slot, first)}`}
                         onPress={() => onChoose(slot)}
                         style={({ pressed }) => [styles.slot, styles.empty, { borderColor: colors.accent }, pressed && { backgroundColor: colors.surfaceHover }]}>
                <View style={[styles.picture, styles.plusPicture, { borderColor: colors.accent }]}>
                  <Text style={[styles.plus, { color: colors.accent }]}>+</Text>
                </View>
                <View style={styles.what}>
                  <Text style={[styles.role, { color: colors.text }]}>{name}</Text>
                  <Text style={[styles.hint, { color: colors.muted }]}>{slotHint(format, slot, first)}</Text>
                </View>
              </Pressable>
            );
          }
          return (
            // A filled spot: the card on the left, everything else beside it
            <View key={slot} style={[styles.slot, styles.filled, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${card.name}${gameChanger?.(card.name) ? ', Game Changer' : ''}, your ${name.toLowerCase()}. Opens its menu.`}
                         onPress={() => onOpenCard(deck.cards.indexOf(card))} style={{ width: PICTURE_WIDTH }}>
                <View>
                  <FoilFrame foil={card.foil === true} width={PICTURE_WIDTH} height={PICTURE_HEIGHT} radius={6}>
                    <Image source={pictureSource(card.image)} style={styles.thumb} contentFit="cover" />
                  </FoilFrame>
                  {banned?.(card.name) && <BannedSlash radius={6} />}
                  {gameChanger?.(card.name) && <MissingOutline radius={6} width={3} yellow />}
                  {missing?.(card) && <MissingOutline radius={6} width={3} dashed={missing(card) === 'printing'} inset={gameChanger?.(card.name) ? 3 : 0} />}
                  {gameChanger?.(card.name) && <GameChangerBadge size={8} />}
                </View>
                {/* The thin line just under the picture: set symbol (rarity colour), set code and number, price */}
                <TileInfo card={card} width={PICTURE_WIDTH} price={prices.eachByKey.get(String(slot))} currency={prices.currency} setIcon={setIcons.data?.get(card.set.toLowerCase())} />
              </Pressable>

              {/* Beside the card, and as tall as it: the words, then the two buttons at the bottom */}
              <View style={styles.side}>
                {/* The name, the role and cost, the type, then the rules text (no flavor text), which scrolls if longer.
                    Tapping here opens the card too. */}
                <Pressable accessible={false} onPress={() => onOpenCard(deck.cards.indexOf(card))} style={styles.words}>
                  <Text style={[styles.role, { color: colors.text }]} numberOfLines={1}>{card.name}</Text>
                  <View style={styles.roleRow}>
                    <Text style={[styles.hint, { color: colors.muted }]} numberOfLines={1}>{name}</Text>
                    {card.manaCost ? <ManaCost cost={card.manaCost} size={13} /> : null}
                  </View>
                  {/* The card's type, like "Legendary Creature — Human Wizard", after the casting cost */}
                  {card.typeLine ? <Text style={[styles.hint, { color: colors.muted }]} numberOfLines={1}>{card.typeLine}</Text> : null}
                  <RulesText card={card} />
                </Pressable>
                <View style={styles.buttons}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Change the ${name.toLowerCase()}`} onPress={() => onChoose(slot)}
                             style={[styles.button, { backgroundColor: colors.surfaceHover }]}>
                    <Text style={[styles.buttonText, { color: colors.text }]}>Change</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Move ${card.name} back into the deck`} onPress={() => onMoveToDeck(slot)}
                             style={[styles.button, { backgroundColor: colors.surfaceHover }]}>
                    <Text style={[styles.buttonText, { color: colors.text }]}>Move to deck</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// A card's rules text (the words on it, without the flavor text), in a box that
// fills the room under its name and scrolls when the text is longer. A card with no
// text (or while it's being looked up) leaves the box empty.
function RulesText({ card }: { card: DeckCard }) {
  const colors = useColors();
  const rules = useQuery({
    queryKey: ['rules', card.set, card.number],
    queryFn: () => loadRulesText(card.set, card.number),
    staleTime: Infinity,
  });
  const text = (rules.data ?? []).map((face) => (face.name ? `${face.name}: ${face.text}` : face.text)).join('\n\n');
  if (!text) return <View style={styles.rulesBox} />;
  return (
    <ScrollView style={styles.rulesBox} nestedScrollEnabled showsVerticalScrollIndicator={false}>
      <SymbolText inline style={[styles.rules, { color: colors.text }]}>{text}</SymbolText>
    </ScrollView>
  );
}

// The look: a small heading, then the spots side by side (wrapping on a narrow screen)
const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingBottom: 6, gap: 6 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between' },
  title: { fontSize: FONT.caption, fontWeight: '700', letterSpacing: 1.2 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { flex: 1, minWidth: 240, borderWidth: 1, borderRadius: ROUND.medium, padding: 8, gap: 6 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderStyle: 'dashed' },
  // A filled spot is a row: the card, then the words and buttons (wide enough that both buttons fit)
  filled: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', minWidth: 300 },
  side: { flex: 1, minWidth: 0, height: PICTURE_HEIGHT, gap: 6 },
  words: { flex: 1, minHeight: 0, gap: 1 },
  picture: { width: EMPTY_WIDTH, height: EMPTY_HEIGHT, borderRadius: ROUND.small },
  plusPicture: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  plus: { fontSize: FONT.title, fontWeight: '300' },
  thumb: { width: '100%', height: '100%' },
  what: { flex: 1, minWidth: 0, gap: 1 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rulesBox: { flex: 1, minHeight: 0 },
  rules: { fontSize: FONT.caption, lineHeight: 14 },
  role: { fontSize: FONT.body, fontWeight: '700' },
  hint: { fontSize: FONT.caption },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { borderRadius: ROUND.small, paddingHorizontal: 10, paddingVertical: 5 },
  buttonText: { fontSize: FONT.caption, fontWeight: '600' },
});
