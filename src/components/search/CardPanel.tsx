/* =====================================================================
   THE CARD AREA
   Everything under the search box: the Language picker, the card's
   picture with the round Share and "+" Add to binder buttons beside it,
   the Flip and Foil buttons, the name / set / artist line, the Set and
   Version pickers, the Notes and Rules and Format Legality boxes, and
   the prices.
   It remembers which printing, side and language is showing. The Card
   Finder draws a fresh one for every card looked up, so each new card
   starts on the printing Scryfall found.
   Before any card is looked up, it shows the back of a card and
   greyed-out pickers.
   On a phone the Share and "+" buttons float just inside the card's
   right edge; on a wider screen (a tablet or computer) they sit beside
   the card. The card's rules text is in a small box (under the card's name
   in a wide window, just above the prices on a phone). The prices are above
   Notes and Rules. In a wide window there
   are two columns: the card on the left, and the Set and Version pickers,
   prices and boxes on the right. When the window is also tall enough, the
   card's column stays put and only the right one scrolls.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useContentWidth } from '@/hooks/useMenuStyle';
import { router } from 'expo-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { FOIL_COLORS } from '@/components/binder/FoilFrame';
import { loadLanguages, type ScryfallCard } from '@/lib/scryfall';
import {
  CARD_BACK, cardSearchParams, costAndType, faceName, finishChoices, finishFor, groupBySet, imageFor, nextFinish, type Finish,
  isDoubleSided, languageName, versionLabel, type SetGroup,
} from '@/lib/cards';
import type { BinderCard } from '@/lib/binderStorage';
import { detailsOf, flavorNameOf } from '@/lib/cardDetails';
import { addedPriceNotes } from '@/lib/addedPrice';
import type { ListCard } from '@/lib/listStorage';
import { openLink, shareLink } from '@/lib/links';
import { hapticTap } from '@/lib/haptics';
import { useShortcutKeys } from '@/hooks/useShortcutKeys';
import { useColors } from '@/hooks/useTheme';
import { MAX_CONTENT_WIDTH } from '@/theme/colors';
import SetPicker, { EMPTY_PICKER_TEXT } from './SetPicker';
import CardPicture from './CardPicture';
import { Legality, Rulings, RulesBox } from './CardNotes';
import AddToBinder, { type AddToBinderHandle } from './AddToBinder';
import PricePanel from './PricePanel';
import { PickerButton, PickerSheet, SheetRowText, type Anchor } from './PickerSheet';
import VersionPictures from './VersionPictures';
import { PAGE_WIDTH } from './SearchBox';

import { SITE_URL } from '@/lib/site';
// Scryfall's own site icon, for the button that opens the card on Scryfall
const SCRYFALL_ICON = require('../../../assets/images/scryfall.png') as number;
// How long "Link copied!" stays visible (2 seconds)
const TOAST_MS = 2000;

// The app's public web address for the Card Finder. A shared link
// always points here, so it opens in any browser, even when it was
// shared from the phone app.
const PUBLIC_SEARCH_ADDRESS = `${SITE_URL}search`;

// The card picture is never wider than this (in points)
const CARD_MAX_WIDTH = 400;
// A card's height compared with its width (the same shape CardPicture draws)
const CARD_SHAPE = 680 / 488;
// The shortest window area where the card's column stays put (shorter ones,
// like a phone turned sideways, scroll as one page), and the narrowest the
// card is shrunk to so that its column fits
const FITTED_MIN_HEIGHT = 480;
const FITTED_MIN_CARD = 200;

// Which layout the room gives: "twoColumns" when it's wide enough, and
// "fitted" when it's also tall enough for the card's side to stay put while
// the details scroll. The search screen asks too, to stop its own scrolling.
export function cardLayout(contentWidth: number, viewHeight: number) {
  const areaWidth = Math.min(contentWidth, MAX_CONTENT_WIDTH) - 32;
  const twoColumns = areaWidth >= 760;
  return { areaWidth, twoColumns, fitted: twoColumns && viewHeight >= FITTED_MIN_HEIGHT };
}

// One of the two columns: its own scrolling area when "scrolls", otherwise
// a plain box that is part of the page. "roomAtEnd" leaves a gap under the
// last thing when scrolled to the bottom.
function Column({ scrolls, style, roomAtEnd, children }: {
  scrolls: boolean; style: StyleProp<ViewStyle>; roomAtEnd?: boolean; children: ReactNode;
}) {
  if (!scrolls) return <View style={style}>{children}</View>;
  return (
    <ScrollView style={style} contentContainerStyle={roomAtEnd && styles.columnEnd} showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

type Props = {
  // The card that was looked up and all its printings (missing before a
  // search)
  result?: { card: ScryfallCard; prints: ScryfallCard[] };
  // A shared link can ask for the back side or another language
  startFace: number;
  startLang: string | null;
  // Each set's symbol picture (once it has downloaded)
  setIcons?: Map<string, string>;
  // The finish wanted: not foil, foil or etched. It's kept by the Card
  // Finder, so it carries on to the next card looked up (the same as the
  // original site).
  finish: Finish;
  setFinish: (finish: Finish) => void;
  // A card is being looked up (shows the spinner)
  busy: boolean;
  // Say something to screen readers
  announce: (text: string) => void;
  // Is someone using the binders (so the "+" Add to binder shows)?
  usingBinders: boolean;
  // The binder this screen was opened from, if any
  fromBinder: string | null;
  // The list this screen was opened from, if any (the "+" adds to it)
  toList: string | null;
  // The deck card this screen was opened from, if any (the "+" changes that card)
  toDeck: { id: string; at: number } | null;
  // Show a message under the search box (red if it's a problem), or
  // clear it (null)
  onMessage: (text: string | null, isError?: boolean) => void;
  // How tall the area the card sits in is (0 until it has been measured)
  viewHeight: number;
};

// What a tap on the finish button changes it to, in words (for the hint
// screen readers read out)
function nextFinishName(print: ScryfallCard | undefined, finish: Finish): string {
  if (!print) return 'the next finish';
  const next = nextFinish(print, finish);
  return next === 'etched' ? 'etched foil' : next === 'foil' ? 'foil' : 'not foil';
}

export default function CardPanel(props: Props) {
  const { result, startFace, startLang, setIcons, finish: wantedFinish, setFinish, busy, announce } = props;
  const { usingBinders, fromBinder, toList, toDeck, onMessage } = props;
  const colors = useColors();
  // The "+" Add to binder button (the A key presses it)
  const addRef = useRef<AddToBinderHandle>(null);

  // How much room there is, to decide where the buttons and prices go:
  // the width of the area the card sits in, the card's own width, and
  // the room left over on each side of it
  const width = useContentWidth();
  // Wide enough for two columns? Then the card's column takes a bit under half
  const { areaWidth, twoColumns, fitted } = cardLayout(width, props.viewHeight);
  // How tall everything in the card's column is apart from the picture
  // (the Language box, buttons and name), measured once it's drawn
  const [aroundCard, setAroundCard] = useState(250);
  const cardArea = twoColumns ? Math.round(areaWidth * 0.46) : areaWidth;
  // When the column stays put, the picture is made small enough for all of it to fit
  const widest = twoColumns ? cardArea - 128 : Math.min(CARD_MAX_WIDTH, areaWidth);
  const tallest = Math.floor((props.viewHeight - aroundCard - 12) / CARD_SHAPE);
  const cardWidth = fitted ? Math.max(FITTED_MIN_CARD, Math.min(widest, tallest)) : widest;
  const besideWidth = (cardArea - cardWidth) / 2;
  const buttonsBeside = besideWidth >= 64;    // room for a 48-point button and a gap

  // The card's printings, grouped by set, newest set first. (useMemo
  // only redoes this when the printings or the set symbols change.)
  const sets = useMemo(
    () => (result ? groupBySet(result.prints, setIcons) : []),
    [result, setIcons],
  );

  // Where to start: the printing Scryfall found (for a name search,
  // usually the newest one; for a shared link, the exact one).
  const startPrint = useMemo(() => {
    if (!result || sets.length === 0) return null;
    return sets.flatMap((s) => s.prints).find((p) => p.id === result.card.id) ?? sets[0].prints[0];
  }, [result, sets]);

  // What's showing: which printing, which side (0 = front, 1 = back) and
  // which language (null = the printing's own language). Each starts
  // from the values above when this card area is first drawn.
  const [printId, setPrintId] = useState(startPrint?.id ?? null);
  const [face, setFace] = useState(startPrint && isDoubleSided(startPrint) ? startFace : 0);
  const [lang, setLang] = useState(startLang);

  // Whether the Language list is open. (The Set picker keeps track of its
  // own; the versions are pictures, not a list.)
  const [openSheet, setOpenSheet] = useState<'language' | null>(null);
  // Where the box that opened the list is on the screen (the list drops down under it)
  const [anchor, setAnchor] = useState<Anchor | undefined>(undefined);

  // The printing and set that go with printId
  const print = sets.flatMap((s) => s.prints).find((p) => p.id === printId) ?? startPrint;
  const currentSet: SetGroup | null = sets.find((s) => print && s.prints.includes(print)) ?? null;

  // Every language this exact printing was made in (downloaded in the
  // background; until then, just its own language, greyed out)
  const languages = useQuery({
    queryKey: ['languages', print?.set, print?.collector_number],
    queryFn: () => loadLanguages(print!, languageName),
    enabled: Boolean(print),
  });
  // The language version being shown (the printing itself if it's in its
  // own language, or the languages haven't loaded yet)
  const shown = (lang && languages.data?.find((v) => v.lang === lang)) || print;

  // The language showing now (the printing's own, or the one chosen)
  const effectiveLang = shown?.lang ?? print?.lang ?? 'en';
  // The language the other versions are matched to. Phyrexian isn't a real
  // language, so it counts as all of them: a Phyrexian card can be picked
  // whatever language is chosen, and looking at one doesn't change what the
  // other versions are matched to (English).
  const chosenLang = effectiveLang === 'ph' ? 'en' : effectiveLang;

  // The other versions in this set: which languages each is made in. Only
  // looked up when a language other than English is chosen (an English
  // printing is in English, and one made in only another language says so
  // itself). The lookups are kept, so they're quick the next time.
  const versions = currentSet?.prints ?? [];
  const otherLanguages = useQueries({
    queries: versions.map((v) => ({
      queryKey: ['languages', v.set, v.collector_number],
      queryFn: () => loadLanguages(v, languageName),
      enabled: chosenLang !== 'en' && v.id !== print?.id,
    })),
  });

  // For a version: the printing of it in the language chosen (its picture is
  // then in that language), or null if it isn't made in that language. While
  // its languages are still loading it's counted as available.
  function variantFor(version: ScryfallCard): ScryfallCard | null {
    if (version.lang === 'ph' || version.lang === chosenLang) return version;
    const index = versions.indexOf(version);
    const query = version.id === print?.id ? languages : otherLanguages[index];
    const found = query?.data?.find((v) => v.lang === chosenLang);
    if (found) return found;
    return query?.isLoading ? version : null;
  }

  // The finish for this printing: the one wanted if it comes in it
  // (printings with no foil version are always not foil, and ones made only
  // in foil are always a foil). The button steps through the finishes it
  // really comes in.
  const finish: Finish = print ? finishFor(print, wantedFinish) : 'nonfoil';
  const finishes: Finish[] = print ? finishChoices(print) : ['nonfoil'];
  const canChange = finishes.length > 1;

  // Whenever the printing changes, remember the finish the way it now shows
  // (so it carries on to the next version, the same as the original).
  // This runs only when the printing changes ([print?.id]), not every
  // time the finish does.
  useEffect(() => {
    if (print) setFinish(finishFor(print, wantedFinish));
  }, [print?.id]);

  // Switch to another printing: front side, in its own language.
  function selectPrint(next: ScryfallCard) {
    setPrintId(next.id);
    setFace(0);
    setLang(null);
  }

  // Pick another version in the same set (from the pictures): front side,
  // and the language chosen carries over
  function selectVersion(next: ScryfallCard) {
    setPrintId(next.id);
    setFace(0);
    setLang(next.lang === 'ph' || chosenLang === next.lang ? null : chosenLang);
  }

  // A grayed-out version was tapped: say why it can't be picked
  function versionBlocked(version: ScryfallCard) {
    const own = languageName(version.lang);
    showToast(version.lang !== 'en'
      ? `#${version.collector_number} is only in ${own}. Choose ${own} under Language to pick it.`
      : `#${version.collector_number} isn't printed in ${languageName(chosenLang)}. Choose another language to pick it.`);
  }

  // Switch to another set, on its first printing.
  function selectSet(set: SetGroup) {
    selectPrint(set.prints[0]);
  }

  // Flip a two-sided card over (with a small tap felt in the phone).
  function flip() {
    hapticTap();
    setFace(face === 0 ? 1 : 0);
  }

  /* ----- Sharing a link to the card ----- */

  // The "Link copied!" message beside the Share button (web only: phones
  // show their own Share menu instead)
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function showToast(message: string) {
    setToast(message);
    announce(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }
  // Stop the timer if the card area goes away.
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Tapping Share: on a phone, open its Share menu with a link to this
  // exact card (set, version, side, language and foil). In a browser,
  // use its share menu if it has one, or copy the link (see lib/links).
  async function share() {
    if (!print || !shown) return;
    const params = cardSearchParams(print, face, shown.lang, finish);
    const url = `${PUBLIC_SEARCH_ADDRESS}?${params}`;
    const title = `${print.name} — ${print.set_name}`;
    const outcome = await shareLink(url, title);
    if (outcome === 'copied') showToast('Link copied!');
  }

  /* ----- Adding the card to a binder ----- */

  // The card being shown, as a binder saves it: this exact set, version,
  // side and language, whether it's foil, the picture to show
  // (the smaller "normal" size is plenty, and downloads faster), when
  // it's added (now), and the details saved with every card: the set's
  // name, rarity, colors, type, mana value and release date (see
  // cardDetails.ts and the binder file's columns in binderCsv.ts), and
  // today's price, kept as the price it was added at (see addedPrice.ts).
  function cardEntry(): BinderCard {
    const side = isDoubleSided(print!) ? face : 0;
    return {
      name: print!.name,
      set: print!.set,
      number: print!.collector_number,
      face: side,
      lang: shown!.lang !== print!.lang ? shown!.lang : undefined,   // only saved if switched
      foil: finish !== 'nonfoil' ? true : undefined,                // only saved if foil (or etched)
      image: imageFor(shown!, side, ['normal', 'large']) ?? CARD_BACK,
      added: new Date().toISOString(),
      extra: { ...detailsOf(print!), ...(finish === 'etched' ? { Foil: 'etched' } : {}), ...addedPriceNotes(print!, finish) },
    };
  }

  // The card being shown, as a list saves it: the same as for a binder,
  // plus its casting cost and type line (shown under its name in the list)
  function listEntry(): ListCard {
    return { ...cardEntry(), ...costAndType(print!, isDoubleSided(print!) ? face : 0) };
  }

  /* ----- Shortcut keys for the card (computers only: see the Keyboard shortcuts window) ----- */

  // Show the version a step before (-1) or after (+1) the one showing,
  // in this set, skipping any grayed out in the language chosen. It stops
  // at the first and last (no wrapping around).
  function stepVersion(step: number) {
    const prints = currentSet!.prints;
    const index = prints.indexOf(print!);
    let at = index + step;
    while (prints[at] && variantFor(prints[at]) === null) at += step;
    const next = prints[at];
    if (!next) {
      announce(prints.length === 1 ? 'This set has only one version.'
        : step > 0 ? 'This is the last version in this set.' : 'This is the first version in this set.');
      return;
    }
    selectVersion(next);
    announce(`Version ${at + 1} of ${prints.length}: ${versionLabel(next)}`);
  }

  // Show the set a step before (-1) or after (+1) the one showing.
  function stepSet(step: number) {
    const index = sets.indexOf(currentSet!);
    const next = sets[index + step];
    if (!next) {
      announce(sets.length === 1 ? 'This card was printed in only one set.'
        : step > 0 ? 'This is the last set.' : 'This is the first set.');
      return;
    }
    selectSet(next);
    announce(`Set ${index + step + 1} of ${sets.length}: ${next.name}`);
  }

  //  [ / ]  previous / next version     { / }  previous / next set
  //  F      flip a two-sided card       S      share
  //  A      add to binder               B      back to the binder you came from
  useShortcutKeys((event) => {
    const key = event.key;
    if (key === 'b' || key === 'B') {
      if (toDeck) {
        event.preventDefault();
        router.navigate(`/binders/deck/${encodeURIComponent(toDeck.id)}` as never);
        return;
      }
      if (toList) {
        event.preventDefault();
        router.navigate(`/binders/list/${encodeURIComponent(toList)}` as never);
        return;
      }
      if (!usingBinders || !fromBinder) { announce('There\'s no binder to go back to.'); return; }
      event.preventDefault();
      router.navigate(`/binders/${encodeURIComponent(fromBinder)}`);
      return;
    }
    if (!['[', ']', '{', '}', 'f', 'F', 's', 'S', 'a', 'A'].includes(key)) return;
    event.preventDefault();
    if (!print || !shown) { announce('Search for a card first.'); return; }
    if (key === 'a' || key === 'A') {
      if (!usingBinders) { announce('Sign in, or use the app locally, to add cards to a binder.'); return; }
      addRef.current?.activate();
      return;
    }
    if (key === '[' || key === ']') stepVersion(key === ']' ? 1 : -1);
    else if (key === '{' || key === '}') stepSet(key === '}' ? 1 : -1);
    else if (key === 'f' || key === 'F') {
      if (!isDoubleSided(print)) { announce('This card has only one side.'); return; }
      const next = face === 0 ? 1 : 0;
      setFace(next);
      announce(`Showing the ${next === 1 ? 'back' : 'front'}: ${faceName(print, next)}`);
    } else {
      share();
      announce('Sharing a link to this card.');
    }
  });

  /* ----- What's drawn ----- */

  // The picture for the side and language showing (null: the card back)
  const pictureUrl = shown ? imageFor(shown, face) : null;
  const pictureAlt = shown ? `${faceName(shown, face)} — ${shown.set_name}` : '';
  // The languages to offer: the downloaded list, or just this one. Some
  // languages are printed as their own version of the card with its own number
  // (like the Phyrexian Sheoldred, the Apocalypse #369 in Dominaria United), so
  // they aren't in this printing's own list. Those versions of this set are
  // added to the list too; picking one switches to that version.
  // (Phyrexian isn't a real language, so it's never in the list: its versions
  // can be picked whatever language is chosen.)
  const ownLanguages = (languages.data ?? (print ? [print] : [])).filter((v) => v.lang !== 'ph');
  const languageVersions = versions.filter((v) => v.lang !== 'en' && v.lang !== 'ph' && !ownLanguages.some((own) => own.lang === v.lang));
  const languageOptions = [...ownLanguages, ...languageVersions];
  const currentLanguage = languageOptions.find((v) => v.lang === shown?.lang) ?? null;

  // Where the round buttons go: just past the card's right edge (wide
  // screens), or just inside it (phones)
  const buttonSide = buttonsBeside ? styles.besideLeft : styles.insideRight;

  // The Share button, the "+" and the "Link copied!" message, placed a
  // third and two thirds of the way down the card
  const roundButtons = print && (
    <>
      <View style={[styles.spot, styles.oneThird, buttonSide]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share a link to this card"
          onPress={share}
          style={({ pressed }) => [
            styles.round,
            {
              // A little see-through when it floats on the card
              backgroundColor: buttonsBeside ? colors.surface : `${colors.surface}d9`,
              borderColor: colors.border, boxShadow: colors.shadow,
            },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="share-social" size={22} color={colors.text} />
        </Pressable>
        {/* "Link copied!" just under the Share button */}
        {toast && (
          <View style={[styles.toast, buttonsBeside ? styles.toastLeft : styles.toastRight, { backgroundColor: colors.accent }]}
                pointerEvents="none">
            <Text style={[styles.toastText, { color: colors.accentText }]}>{toast}</Text>
          </View>
        )}
      </View>

      {/* "+": for someone using the binders, or opened from a list (lists
          are kept on this device), once a card is showing */}
      {(usingBinders || toList || toDeck) && (
        <View style={[styles.spot, styles.twoThirds, buttonSide]}>
          <AddToBinder ref={addRef} cardEntry={cardEntry} listEntry={listEntry} fromBinder={fromBinder}
                       toList={toList} toDeck={toDeck} onMessage={onMessage} />
        </View>
      )}
    </>
  );

  return (
    <View style={twoColumns ? [styles.columns, fitted && styles.columnsFitted] : null}>
      {/* The card's side (the left column in a wide window). It only scrolls
          if the window is too short even for the smallest picture. */}
      <Column scrolls={fitted} style={twoColumns ? { width: cardArea, flexGrow: 0 } : null}>
      {/* Measured, to know how much height is left for the picture */}
      <View onLayout={(e) => {
        const around = Math.round(e.nativeEvent.layout.height - cardWidth * CARD_SHAPE);
        if (around > 0 && Math.abs(around - aroundCard) > 2) setAroundCard(around);
      }}>
      {/* LANGUAGE: the languages this printing was made in. Greyed out
          while the list loads, or when there's only one. */}
      <PickerButton
        label="Language"
        inline
        disabled={!shown || languageOptions.length < 2}
        accessibilityLabel={`Language: ${shown ? languageName(shown.lang) : EMPTY_PICKER_TEXT}`}
        onPress={(box) => { Keyboard.dismiss(); setAnchor(box); setOpenSheet('language'); }}
        style={[styles.languagePicker, { maxWidth: cardWidth }]}
      >
        <SheetRowText text={shown ? languageName(shown.lang) : EMPTY_PICKER_TEXT} />
      </PickerButton>

      {/* THE CARD, with the round Share and "+" buttons beside it (wide
          screens). The card stays centered either way. */}
      <View style={styles.stage}>
        {/* An empty space the same width as the buttons', so the card is centered */}
        {buttonsBeside && <View style={{ width: besideWidth }} />}

        {/* The card itself, and on phones the round buttons on top of it */}
        <View style={{ width: cardWidth }}>
          <CardPicture src={pictureUrl} alt={pictureAlt} busy={busy} />
          {!buttonsBeside && roundButtons}
        </View>

        {/* Wide screens: the round buttons beside the card */}
        {buttonsBeside && (
          <View style={[styles.sideColumn, { width: besideWidth }]}>{roundButtons}</View>
        )}
      </View>

      {/* FLIP (two-sided cards only), FOIL and the round SCRYFALL button,
          side by side under the card */}
      {print && (
        <View style={styles.cardToggles}>
          {isDoubleSided(print) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Flip card"
              onPress={flip}
              style={({ pressed }) => [
                styles.pill,
                { backgroundColor: pressed ? colors.surfaceHover : colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.pillText, { color: colors.text }]}>Flip card ↻</Text>
            </Pressable>
          )}
          {/* The finish button. Not foil looks "ghosted" (see-through, with a
              dashed outline); Foil is filled with a rainbow; Etched is
              filled with silver. Both have black text (on a light fill in
              either theme, so it's always easy to read). Each tap steps to
              the next finish the printing comes in. It can't be pressed
              when the printing comes in only one finish (very faint if
              that's not foil; it stays as it is if it's a foil). */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Finish: ${finish === 'etched' ? 'etched foil' : finish === 'foil' ? 'foil' : 'not foil'}`}
            accessibilityHint={!canChange
              ? (finish === 'nonfoil' ? 'This printing has no foil version' : 'This printing only comes in one finish')
              : `Tap to change it to ${nextFinishName(print, finish)}`}
            disabled={!canChange}
            onPress={() => { if (print) { hapticTap(); setFinish(nextFinish(print, finish)); } }}
            style={({ pressed }) => [
              styles.pill,
              styles.finishPill,
              finish === 'nonfoil' && [styles.foilOff, { borderColor: colors.border }],
              finish === 'nonfoil' && finishes.length === 1 && styles.foilNone,
              pressed && styles.pressed,
            ]}
          >
            {finish === 'foil' && (
              <LinearGradient colors={[...FOIL_COLORS]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            )}
            {finish === 'etched' && (
              <LinearGradient colors={['#f4f5f7', '#aeb3bc', '#e6e8ec', '#8f959f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            )}
            <Text style={[styles.pillText, styles.foilText, { color: finish === 'nonfoil' ? colors.text : '#000000' }]}>
              {finish === 'etched' ? 'Etched' : 'Foil'}
            </Text>
          </Pressable>
          {/* The Scryfall button: the same 48-point size and rounded corners
              as the round Share and "+" buttons. Opens this card's page on
              Scryfall in a browser. */}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="View on Scryfall (opens a browser)"
            onPress={() => openLink(print.scryfall_uri)}
            style={({ pressed }) => [styles.scryfall, { borderColor: colors.border }, pressed && styles.pressed]}
          >
            <Image source={SCRYFALL_ICON} style={styles.scryfallPicture} accessibilityIgnoresInvertColors />
          </Pressable>
        </View>
      )}

      {/* The card's name, set, number and artist */}
      {print && (
        <View style={styles.cardInfo}>
          {/* A reskinned card shows the name printed on it, with its real name under it */}
          <Text style={[styles.cardName, { color: colors.text }]} accessibilityRole="header">{flavorNameOf(print) ?? print.name}</Text>
          {flavorNameOf(print) ? <Text style={[styles.cardDetails, { color: colors.muted }]}>Real name: {print.name}</Text> : null}
          <Text style={[styles.cardDetails, { color: colors.muted }]}>
            {print.set_name} · #{print.collector_number}
            {print.artist ? ` · Illustrated by ${print.artist}` : ''}
          </Text>
        </View>
      )}

      {/* RULES TEXT, wide window: what the card does, under the name and the
          name in the card's column. Inside the measured part, so
          the picture shrinks a little to make room. (On a phone it comes
          later, just above the prices: see below.) */}
      {print && twoColumns && <RulesBox print={print} />}

      </View>
      </Column>

      {/* The details' side (the right column in a wide window) */}
      <Column scrolls={fitted} style={twoColumns ? styles.details : null} roomAtEnd>
      {/* SET and VERSION: side by side on wider screens */}
      <View style={[styles.section, styles.pickers]}>
        <SetPicker sets={sets} current={currentSet} onChoose={selectSet} />
        {/* The versions in the set, as small pictures (the ones not made in
            the language chosen are grayed out) */}
        {currentSet && (
          <VersionPictures
            versions={currentSet.prints}
            current={print ?? null}
            variantFor={variantFor}
            onPick={selectVersion}
            onBlocked={versionBlocked}
          />
        )}
      </View>

      {/* The PRICES, NOTES AND RULES and FORMAT LEGALITY: only once a card
          is showing. On a phone the RULES TEXT box comes first, just above
          the prices. */}
      <View style={styles.section}>
        {print && !twoColumns && <RulesBox print={print} />}
        {print && <PricePanel print={print} finish={finish} />}
        {result && <Rulings card={result.card} />}
        {print && <Legality print={print} />}
      </View>
      </Column>

      {/* The Language list (drawn only while open) */}
      {openSheet === 'language' && (
        <PickerSheet
          anchor={anchor}
          title="Language"
          items={languageOptions}
          current={currentLanguage}
          keyOf={(v) => v.lang}
          labelOf={(v) => languageName(v.lang)}
          renderRow={(v, isCurrent) => <SheetRowText text={languageName(v.lang)} bold={isCurrent} />}
          onPick={(v) => { if (languageVersions.includes(v)) selectPrint(v); else setLang(v.lang); setOpenSheet(null); }}
          onClose={() => setOpenSheet(null)}
        />
      )}
    </View>
  );
}

// The look of the card area. "spot" is the place for one round button:
// its middle a third (or two thirds) of the way down the card (the top
// is put there, then pulled back up by half the button's 48 points).
const styles = StyleSheet.create({
  languagePicker: { width: '100%', alignSelf: 'center', marginTop: 10 },
  // The two columns of a wide window, and the right one taking the room left
  columns: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 24 },
  details: { flex: 1, minWidth: 0 },
  // Fitted: the columns fill the window's height, and the right one ends with some room
  columnsFitted: { flex: 1, alignItems: 'stretch' },
  columnEnd: { paddingBottom: 24 },
  stage: { flexDirection: 'row', justifyContent: 'center', marginTop: 14 },
  sideColumn: { position: 'relative' },
  spot: { position: 'absolute', marginTop: -24 },
  oneThird: { top: '33.333%' },
  twoThirds: { top: '66.667%' },
  besideLeft: { left: 12 },
  insideRight: { right: 10 },
  round: {
    width: 48, height: 48, borderRadius: ROUND.large, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  toast: { position: 'absolute', top: 56, width: 110, paddingHorizontal: 8, paddingVertical: 5, borderRadius: ROUND.small },
  toastText: { fontSize: FONT.small, textAlign: 'center' },
  toastLeft: { left: 0 },
  toastRight: { right: 0 },
  cardToggles: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 14 },
  // The Scryfall button: 48 points, with its picture clipped to the rounded corners
  scryfall: { width: 48, height: 48, borderRadius: ROUND.large, borderWidth: 1, overflow: 'hidden' },
  scryfallPicture: { width: '100%', height: '100%' },
  pill: { minHeight: 44, paddingHorizontal: 18, borderRadius: ROUND.pill, justifyContent: 'center', borderWidth: 1 },
  pillText: { fontSize: FONT.body },
  foilText: { fontWeight: '600' },
  // The finish button's rainbow or silver is drawn behind its text, so the
  // button clips it to its rounded corners
  finishPill: { overflow: 'hidden' },
  foilOff: { borderStyle: 'dashed', opacity: 0.55 },
  foilNone: { opacity: 0.25 },
  cardInfo: { alignItems: 'center', marginTop: 12, gap: 2 },
  cardName: { fontSize: FONT.heading, fontWeight: '700', textAlign: 'center' },
  cardDetails: { fontSize: FONT.body, lineHeight: 23, textAlign: 'center' },
  section: { width: '100%', maxWidth: PAGE_WIDTH, alignSelf: 'center' },
  pickers: { gap: 14, marginTop: 16 },
  pickersRow: { flexDirection: 'row' },
  half: { flex: 1, minWidth: 0 },
});
