/* =====================================================================
   DECKS (/binders/decks)
   The third page of The Shelf, after Binders and Lists. From top to
   bottom: the search bar (it searches your decks' names AND the cards
   inside them), then your decks, one row each, and a red "+" to add one.
   - on a phone its header has the same small Binders / Lists / Decks
     buttons as the other two pages (see ShelfSwitch.tsx and
     binders/_layout.tsx), and on a wide screen the side menu lists Decks
     under Lists and highlights it here (see SideMenu.tsx)
   - the red "+" asks for a name and a format (Commander, Modern...), then
     opens the new deck
   - tap a row to open the deck
   - the Select button (next to Sort), or press and HOLD a row, or Ctrl+click it, starts PICKING: every row
     shows a circle, a tap picks or un-picks, and a floating bar at the top has Edit, Copy, Share, Reset (greyed:
     a deck has no value to reset) and Delete, the same bar as the Binders and Lists pages. The red "+" hides
     while picking.
   - the Sort button (under the search bar) puts the decks in order: name (the start),
     recently opened, newest, most cards, format, not legal
     first, highest bracket or most cards missing (see shelfSort.ts).
   Each row is plain, like the Lists page: the deck's name in bold, its
   format and how many cards it has under that, and an arrow.
   Decks are saved on this device and in your account (see deckStorage.ts
   and serverSync.ts).
   ===================================================================== */

import { PAGE_WIDTHS } from '@/theme/colors';
import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import EmptyState from '@/components/EmptyState';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TOP_SEARCH_GAP, TOP_SEARCH_PLACE } from '@/components/SearchField';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { useSyncStatus } from '@/hooks/useSyncStatus';
import AccountNotLoaded from '@/components/AccountNotLoaded';
import { emptyPageKind } from '@/lib/syncStatus';
import { useAccount } from '@/hooks/useAccount';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useShelfPicking } from '@/hooks/useShelfPicking';
import DeckSearch from '@/components/decks/DeckSearch';
import PopupWindow from '@/components/PopupWindow';
import ShelfSelectionBar from '@/components/binders/ShelfSelectionBar';
import ShareDialog from '@/components/share/ShareDialog';
import { useShares } from '@/hooks/useShares';
import { useChatAccess } from '@/hooks/useChatAccess';
import { chatCanEdit } from '@/lib/chatAccess';
import { sharedSince, sharesVersion } from '@/lib/shares';
import TextField from '@/components/TextField';
import NewDeckDialog from '@/components/decks/NewDeckDialog';
import RoundAddButton, { ADD_BUTTON_ROOM } from '@/components/RoundAddButton';
import { isCtrlClick } from '@/lib/ctrlClick';
import { addDeck, copyDeck, forgetDeck, loadDecks, nextDeckName, renameDeck, type Deck } from '@/lib/deckStorage';
import { ShelfHeaderBar, ShelfSortBar, useShelfSort } from '@/components/ShelfSort';
import { sortShelf, withShelfHeaders, parseShelfSort, orderBracketGroups } from '@/lib/shelfSort';
import { markOpened, stampsFor } from '@/lib/shelfStamps';
import { loadOwned, marksFor } from '@/lib/deckOwnership';
import { readImportSource, importIntoDeck, summaryText } from '@/lib/deckImportRun';
import { deckProblems } from '@/lib/deckLegality';
import { useBannedIn } from '@/lib/bannedCards';
import type { ImportedDeck } from '@/lib/deckImport';
import { deckFormat } from '@/lib/deckFormats';
import { bracketText, countFastMana, countGameChangers, effectiveBracket, hasBrackets } from '@/lib/deckBrackets';
import { gameChangersReady, useGameChangers } from '@/lib/gameChangers';
import { cardCountText } from '@/lib/binderStorage';
import { askYesNo, showMessage } from '@/lib/dialogs';
import { hapticTap } from '@/lib/haptics';
import SymbolText from '@/components/SymbolText';

// The page is never wider than the shelf of binders (points), with the
// same space around its edge
const PAGE_MAX_WIDTH = PAGE_WIDTHS.wide;
const PAGE_PADDING = 16;

// The longest a deck's name can be
const NAME_LIMIT = 40;

// How many cards a deck holds, counting every copy, for showing on the
// deck's row. Cards on the Maybe board are only ideas, so they aren't counted.
const cardsIn = (deck: Deck) => deck.cards.filter((card) => card.zone !== 'maybe').reduce((sum, card) => sum + (card.count ?? 1), 0);

// Every card a deck holds, Maybe board included: for the "this can't be
// undone" warnings when deleting, since all of them go
const allCardsIn = (deck: Deck) => deck.cards.reduce((sum, card) => sum + (card.count ?? 1), 0);

// Opening a deck: its page slides in over this one
function openDeck(id: string) {
  markOpened(id);
  router.push(`/binders/deck/${encodeURIComponent(id)}` as never);
}

export default function DecksScreen() {
  const colors = useColors();
  const { usingBinders } = useAccount();
  // The decks, the new deck being made (its name and format), and which
  // window is open: a held deck's options, or Rename (with the name being typed)
  const [decks, setDecks] = useState<Deck[]>(loadDecks);
  // The banned lists of the formats your decks use (to mark a deck that has a banned card in it as not legal)
  const bannedIn = useBannedIn(decks.map((d) => d.format));
  // The Game Changers list (they set the lowest power bracket a Commander deck may have)
  const isGameChanger = useGameChangers();
  const [making, setMaking] = useState(false);
  // The deck whose Share window is open, and which decks are shared (they get a QR symbol)
  const [sharingId, setSharingId] = useState<string | null>(null);
  const isShared = useShares('deck');
  // Which decks a chat assistant may change (asked of the server when this page comes into view; null when not signed in)
  const chatOn = useChatAccess()?.deckEditing === true;
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  // Decks picked together (the Select button, then a tap on each; or hold a row, or Ctrl+click on a computer): their ids.
  // While picking, a tap picks or un-picks a deck instead of opening it, and a floating bar at the top has
  // Edit, Copy, Share, Reset and Delete (the same bar as the Binders and Lists pages).
  const [selected, setSelected] = useState<string[]>([]);
  // How tall the search box is (measured), for the floating bar to cover
  const [coverH, setCoverH] = useState(120);
  const toggleSelected = (id: string) => setSelected((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  // Picking mode: on while anything is picked, or after the Select button is tapped (see hooks/useShelfPicking.ts)
  const { picking, toggle: toggleSelectMode, stop: stopPicking } = useShelfPicking(selected, setSelected);
  // On a computer, the Esc key drops the picked decks (as it does for binders)
  useEscapeKey(picking, stopPicking);

  // Every time this page comes into view (a deck's cards may have changed)
  useFocusEffect(useCallback(() => { setDecks(loadDecks()); }, []));

  // "Create" in the new deck window: make it and open it
  // With a decklist (pasted, a link or a file) the deck is filled from it: the
  // list is read first (a list that can't be read leaves the window open, with
  // nothing made); a name left as it was suggested takes the list's own name,
  // and the list's format wins over the one picked
  async function create(name: string, format: string, source?: string) {
    let imported: ImportedDeck | undefined;
    if (source) {
      try {
        imported = await readImportSource(source);
      } catch (err) {
        showMessage("Couldn't import that", (err as Error).message);
        return;
      }
    }
    const keptSuggestion = name.trim() === nextDeckName();
    const id = addDeck(keptSuggestion && imported?.name ? imported.name.slice(0, 40) : name, imported?.format ?? format);
    let skipped: string | null = null;
    if (imported) {
      try {
        const summary = await importIntoDeck(id, imported);
        if (summary.notFound.length > 0 || (summary.toMaybe ?? 0) > 0) skipped = summaryText(summary);
      } catch (err) {
        skipped = `The deck was made, but its cards couldn't be added. ${(err as Error).message}`;
      }
    }
    setMaking(false);
    setDecks(loadDecks());
    openDeck(id);
    if (skipped) showMessage('Import finished', skipped);
  }

  // "Save" in the Edit window
  function saveName() {
    if (!renaming) return;
    renameDeck(renaming.id, renaming.name);
    setRenaming(null);
    setDecks(loadDecks());
  }

  // "Copy" for the picked decks: each copy has the same format, bracket and cards, and a name with a number added
  // (like "Xan (1)"); it goes at the end of the page
  function copyPicked(ids: string[]) {
    for (const id of ids) copyDeck(id);
    setDecks(loadDecks());
  }

  // "Delete" for the picked decks: ask once, then delete each
  async function deletePicked(ids: string[]) {
    const doomed = loadDecks().filter((d) => ids.includes(d.id));
    if (doomed.length === 0) return;
    const yes = await askYesNo(
      doomed.length === 1 ? `Delete ${doomed[0].name}?` : `Delete these ${doomed.length} decks?`,
      `${doomed.map((d) => d.name).join(', ')}: ${cardCountText(doomed.reduce((sum, d) => sum + allCardsIn(d), 0))} in all. This can't be undone.`,
      'Yes, delete', 'No');
    if (!yes) return;
    for (const deck of doomed) forgetDeck(deck.id);
    setDecks(loadDecks());
  }

  // With no decks: are there really none, or is the account still on its way
  // (or out of reach)? When a sync starts or ends, read the decks again,
  // since it may have brought some down
  const sync = useSyncStatus();
  const nothingKind = emptyPageKind(sync);
  useEffect(() => {
    if (decks.length === 0 && !sync.running) setDecks(loadDecks());
  }, [sync.running, sync.loaded]);

  // The decks in the order chosen with the Sort button, with a header bar before
  // each group when the sort has groups (format, legal or not...)
  const { saved: sortSaved, headersOn } = useShelfSort('decks');
  // A Commander deck's power bracket, raised to the lowest its Game Changers allow (none for other formats)
  const bracketOf = (deck: Deck) => (hasBrackets(deck.format) ? effectiveBracket(deck.bracket, countGameChangers(deck.cards, isGameChanger), countFastMana(deck.cards)) : undefined);
  // (the sorted list is made again when the Game Changers list arrives)
  const gameChangersLoaded = gameChangersReady();
  const rows = useMemo(() => {
    const stamps = stampsFor(decks.map((d) => d.id));
    // What you own is only read when it's needed (for "Most cards missing")
    const owned = parseShelfSort('decks', sortSaved).sort === 'missing' ? loadOwned() : null;
    const items = decks.map((deck) => ({
      id: deck.id,
      name: deck.name,
      deck,
      cards: cardsIn(deck),
      format: deckFormat(deck.format).name,
      // A Commander deck's power bracket (none for other formats, or one not rated)
      bracket: bracketOf(deck),
      legal: deckProblems(deck, deckFormat(deck.format), (name) => bannedIn(deck.format, name)).length === 0,
      // Cards in the deck that you don't have in any binder (every copy counted)
      missing: owned ? marksFor(deck.cards, owned).reduce((sum, mark, i) => sum + (mark === false ? (deck.cards[i].count ?? 1) : 0), 0) : 0,
      used: stamps[deck.id].used,
      made: stamps[deck.id].made,
      shared: sharedSince('deck', deck.id),
    }));
    return withShelfHeaders('decks', sortShelf('decks', items, sortSaved), sortSaved, headersOn);
  }, [decks, sortSaved, headersOn, bannedIn, isGameChanger, gameChangersLoaded, sharesVersion()]);

  // Folding a group of decks away (like all the Bracket 3 decks, or all the Commander decks):
  // the names of the groups that are folded. They all start open.
  const [folded, setFolded] = useState<Set<string>>(new Set());
  function toggleGroup(text: string) {
    setFolded((now) => {
      const next = new Set(now);
      if (next.has(text)) next.delete(text); else next.add(text);
      return next;
    });
  }
  // The rows to draw. When the decks are sorted by format or by bracket, they are grouped BY FORMAT
  // (Commander, Standard, Pioneer...), and inside a format that has power brackets (Commander) they are
  // grouped again by bracket. Every bar says how many decks are under it and folds them away when tapped;
  // folding "Commander" hides all of its brackets too. Other sorts keep their plain bars (folded the same way).
  const shownRows = useMemo(() => {
    type Item = Extract<(typeof rows)[number], { kind: 'item' }>;
    type Out = Item | { kind: 'header'; id: string; text: string; count: number; level: 1 | 2; key: string };
    const out: Out[] = [];
    const items = rows.filter((r): r is Item => r.kind === 'item');
    const sortName = parseShelfSort('decks', sortSaved).sort;
    if (headersOn && (sortName === 'format' || sortName === 'bracket')) {
      // The formats, in the order their first deck appears
      const formats: string[] = [];
      for (const it of items) if (!formats.includes(it.item.format)) formats.push(it.item.format);
      for (const format of formats) {
        const inFormat = items.filter((it) => it.item.format === format);
        const formatKey = `format:${format}`;
        out.push({ kind: 'header', id: `header-${formatKey}`, text: format, count: inFormat.length, level: 1, key: formatKey });
        if (folded.has(formatKey)) continue;
        if (hasBrackets(inFormat[0].item.deck.format)) {
          // Brackets under this format. Sorted by bracket they come in the order their first deck appears (which
          // already follows the chosen direction, Not rated last). Sorted by format the decks are in name order,
          // so the groups are put in bracket order here (highest first, Not rated last) and a renamed deck
          // can't move a whole group.
          let brackets: string[] = [];
          for (const it of inFormat) {
            const name = it.item.bracket ? `Bracket ${it.item.bracket}` : 'Not rated';
            if (!brackets.includes(name)) brackets.push(name);
          }
          if (sortName === 'format') brackets = orderBracketGroups(brackets);
          for (const name of brackets) {
            const inBracket = inFormat.filter((it) => (it.item.bracket ? `Bracket ${it.item.bracket}` : 'Not rated') === name);
            const key = `${formatKey}/${name}`;
            out.push({ kind: 'header', id: `header-${key}`, text: name, count: inBracket.length, level: 2, key });
            if (!folded.has(key)) out.push(...inBracket);
          }
        } else {
          out.push(...inFormat);
        }
      }
      return out;
    }
    // Any other sort: the plain bars from the sort, each folding its own decks
    const counts = new Map<string, number>();
    let group = '';
    for (const row of rows) {
      if (row.kind === 'header') { group = row.text; counts.set(group, 0); } else if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    group = '';
    for (const row of rows) {
      if (row.kind === 'header') { group = row.text; out.push({ kind: 'header', id: row.id, text: row.text, count: counts.get(group) ?? 0, level: 1, key: row.text }); } else if (!group || !folded.has(group)) out.push(row);
    }
    return out;
  }, [rows, folded, headersOn, sortSaved]);

  // Not signed in and not using the app on this device: the shelf shows how to start
  if (!usingBinders) return <Redirect href="/binders" />;

  return (
    // The keyboard pushes everything up instead of covering the search bar
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                          keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <FlatList
        showsVerticalScrollIndicator={false}
        data={shownRows}
        keyExtractor={(row) => (row.kind === 'header' ? row.id : row.item.id)}
        contentContainerStyle={[styles.page, { paddingBottom: ADD_BUTTON_ROOM }]}
        keyboardShouldPersistTaps="handled"
        // At the top: the search bar (drawn over the decks below, so its
        // drop-down can cover them), and the Sort button
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerTop} onLayout={(event) => setCoverH(event.nativeEvent.layout.height)}>
              <DeckSearch onPick={openDeck} />
            </View>
            <ShelfSortBar area="decks" onSelect={toggleSelectMode} picking={picking} />
          </View>
        }
        ListHeaderComponentStyle={styles.headerOnTop}
        // No decks yet: an intentional empty page, not a blank screen
        ListEmptyComponent={nothingKind !== 'empty' ? <AccountNotLoaded kind={nothingKind} /> : (
          <EmptyState picture={{ source: require('../../../../assets/images/deckbox-outline.svg'), width: 54, height: 41 }} title="No decks yet" text="Tap the red + to start one." />
        )}
        renderItem={({ item: row }) => {
          // A header bar between groups
          if (row.kind === 'header') {
            const bar = <ShelfHeaderBar text={row.text} count={row.count} collapsed={folded.has(row.key)} onToggle={() => toggleGroup(row.key)} />;
            // A bracket bar sits a little in from its format's bar
            return row.level === 2 ? <View style={{ marginLeft: 18 }}>{bar}</View> : bar;
          }
          const item = row.item.deck;
          return (
          // One deck: tap to open, hold to pick it, Ctrl+click (Cmd on a Mac) to pick several
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${deckFormat(item.format).name}${bracketOf(item) ? `, ${bracketText(bracketOf(item))}` : ''}, ${cardCountText(cardsIn(item))}${deckProblems(item, deckFormat(item.format), (name) => bannedIn(item.format, name)).length > 0 ? ', not legal' : ''}${chatOn && chatCanEdit(item.id) ? ', a chat assistant can edit it' : ''}`}
            accessibilityHint="Opens the deck. Hold to pick it, or use the Select button."
            accessibilityState={{ selected: selected.includes(item.id) }}
            onPress={(event) => (picking || isCtrlClick(event) ? toggleSelected(item.id) : openDeck(item.id))}
            onLongPress={() => { hapticTap(); setSelected((now) => (now.includes(item.id) ? now : [...now, item.id])); }}
            delayLongPress={500}
            style={({ pressed }) => [styles.row, { backgroundColor: selected.includes(item.id) ? `${colors.accent}2e` : pressed ? colors.surfaceHover : colors.surface, borderColor: selected.includes(item.id) ? colors.accent : colors.border }]}
          >
            {/* While picking, every deck has a circle: orange with a check once picked (the highlight is the main sign; the check is for people who can't tell it), empty before */}
            {picking && (selected.includes(item.id)
              ? <Ionicons name="checkmark-circle" size={24} color={colors.accent} />
              : <Ionicons name="ellipse-outline" size={24} color={colors.muted} />)}
            <View style={styles.rowText}>
              <SymbolText style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>{item.name}</SymbolText>
              <Text style={[styles.rowCount, { color: colors.muted }]}>
                {deckFormat(item.format).name} · {cardCountText(cardsIn(item))}
                {/* A Commander deck with a power bracket says which (Bracket 3 · Clash) */}
                {bracketOf(item) ? <Text style={{ color: colors.accent, fontWeight: '700' }}> · {bracketText(bracketOf(item))}</Text> : null}
                {/* A deck that isn't legal says so, in red (too many cards, or a banned card in it) */}
                {deckProblems(item, deckFormat(item.format), (name) => bannedIn(item.format, name)).length > 0
                  ? <Text style={{ color: colors.error, fontWeight: '700' }}> · Not legal</Text> : null}
                {/* A deck a chat assistant may change says so (both switches are on: see lib/chatAccess.ts) */}
                {chatOn && chatCanEdit(item.id) ? <Text style={{ color: colors.accent, fontWeight: '700' }}> · Chat can edit</Text> : null}
              </Text>
            </View>
            {/* A shared deck has a small QR symbol before the arrow */}
            {isShared(item.id) && <Ionicons name="qr-code-outline" size={18} color={colors.muted} accessibilityLabel="Shared" />}
            <Ionicons name="chevron-forward" size={22} color={colors.muted} />
          </Pressable>
          );
        }}
      />

      {/* The red "+", and the window it opens: a name, and the format to build the deck for */}
      {/* (Hidden while picking, so it can't be tapped by mistake) */}
      {!picking && <RoundAddButton label="Add deck" onPress={() => setMaking(true)} />}
      {making && <NewDeckDialog allowImport onCreate={create} onCancel={() => setMaking(false)} />}

      {/* Share: the QR code window */}
      {sharingId && <ShareDialog kind="deck" id={sharingId} name={decks.find((d) => d.id === sharingId)?.name ?? ''} onClose={() => setSharingId(null)} />}

      {/* While decks are picked: the floating bar over the top */}
      {picking && (
        <ShelfSelectionBar
          count={selected.length} noun="deck" total={decks.length} coverHeight={coverH}
          onCopy={() => { const ids = selected; stopPicking(); copyPicked(ids); }}
          onSelectAll={() => setSelected(decks.map((d) => d.id))}
          onEdit={() => { const deck = decks.find((d) => d.id === selected[0]); setSelected([]); if (deck) setRenaming({ id: deck.id, name: deck.name }); }}
          onShare={() => { setSharingId(selected[0]); setSelected([]); }}
          onDelete={() => { const ids = selected; setSelected([]); deletePicked(ids); }}
          onDone={stopPicking}
        />
      )}

      {/* Edit: the name in a box, then Save (or Cancel to keep it) */}
      {renaming && (
        <PopupWindow title="Edit deck" onClose={() => setRenaming(null)}
                     buttons={[
                       { label: 'Cancel', onPress: () => setRenaming(null), kind: 'secondary' },
                       { label: 'Save', onPress: saveName, disabled: !renaming.name.trim() },
                     ]}>
          <TextField
            label="Name"
            value={renaming.name}
            onChangeText={(name) => setRenaming({ ...renaming, name })}
            onSubmitEditing={saveName}
            returnKeyType="done"
            selectTextOnFocus
            maxLength={NAME_LIMIT}
            autoCapitalize="words"
          />
        </PopupWindow>
      )}
    </KeyboardAvoidingView>
  );
}

// The page's look, matching the Lists page
const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: PAGE_PADDING, paddingTop: TOP_SEARCH_GAP, gap: 12, width: '100%', maxWidth: PAGE_MAX_WIDTH, alignSelf: 'center', flexGrow: 1 },
  // (the search bar and Sort button sit in the same column as every top search bar)
  header: { gap: 10, marginBottom: 4, ...TOP_SEARCH_PLACE },
  headerOnTop: { zIndex: 10 },
  // The search box (the floating selection bar is laid over it)
  headerTop: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: ROUND.medium, borderWidth: 1 },
  rowText: { flex: 1, gap: 2 },
  rowName: { fontSize: FONT.heading, fontWeight: '700' },
  rowCount: { fontSize: FONT.small },
});
