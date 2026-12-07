/* =====================================================================
   YOUR LISTS (this device's copy)
   Card lists, kept beside your binders on The Shelf tab: a want list,
   cards to trade, upgrades for a deck, and so on. Each list has a name
   and its cards, in the order they were added. A card in a list is saved
   like a card in a binder (its exact printing and picture), plus its
   casting cost and type line, which the list shows under its name.
   Lists are saved the same way as binders:
   - every change is saved on this device first (all the lists together,
     under "lists"), so nothing is lost if the internet drops
   - when signed in, each list is also a .csv file in Google Drive (see
     listCsv.ts and the list part of googleDrive.ts), and its id is that
     file's id. A changed list gets a "needs saving" marker (the time of
     the change) until Drive has the change.
   - used on this device only, the device's copy is the only one, and
     lists get "local-list-..." ids
   This file only works with this device's copy; googleDrive.ts does the
   Drive part.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { storageGet, storageKeys, storageRemove, storageSet } from './storage';
import { sameEntry, type BinderCard } from './binderStorage';
import { lookFields, type ListLook } from './listLook';
import { needsDetails, withDetails } from './cardDetails';
import { withAddedPrice } from './addedPrice';
import type { PriceBook } from './prices';
import { applyEdit, type CardEdit } from './cardEdit';
import type { ScryfallCard } from './scryfall';

// One card in a list: a binder card, plus its casting cost (like
// "{1}{U}{U}") and type line (like "Creature — Elf Druid")
export type ListCard = BinderCard & { manaCost: string; typeLine: string };

// One list: its id, its name, its cards, and how its notebook looks (left out when plain: see listLook.ts)
export type CardList = { id: string; name: string; cards: ListCard[] } & ListLook;

// Where the lists are kept on this device, and the start of each list's
// "needs saving to Drive" marker
const LISTS_KEY = 'lists';
const DIRTY_KEY_PREFIX = 'listDirty:';

/* ---------------------------------------------------------------------
   READING AND SAVING
   --------------------------------------------------------------------- */

// Every list on this device, in order (an empty list if there are none,
// or if what's saved can't be read)
export function loadLists(): CardList[] {
  try {
    const saved = JSON.parse(storageGet(LISTS_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string')
      .map((l) => ({ id: l.id, name: l.name, cards: Array.isArray(l.cards) ? l.cards : [], ...lookFields(l) }));
  } catch {
    return [];
  }
}

// Keep every list on this device, just as given (no "needs saving"
// markers: used for lists that came from Drive). Returns false if the
// device wouldn't save.
export function saveLists(lists: CardList[]): boolean {
  return storageSet(LISTS_KEY, JSON.stringify(lists));
}

// One list, by its id (undefined if there's no such list)
export function findList(id: string): CardList | undefined {
  return loadLists().find((l) => l.id === id);
}

// Change one list on this device and mark it "needs saving to Drive".
// "change" gets the list and returns it changed. Returns false if there's
// no such list, or the device wouldn't save.
function changeList(id: string, change: (list: CardList) => CardList): boolean {
  const lists = loadLists();
  const index = lists.findIndex((l) => l.id === id);
  if (index < 0) return false;
  lists[index] = change(lists[index]);
  if (!saveLists(lists)) return false;
  storageSet(DIRTY_KEY_PREFIX + id, String(Date.now()));
  return true;
}

// Replace a list's cards with what "change" makes of them (used by importing
// cards, see collectionImport.ts). Returns false if there's no such list, or
// the device wouldn't save.
export function changeListCards(id: string, change: (cards: ListCard[]) => ListCard[]): boolean {
  return changeList(id, (l) => ({ ...l, cards: change(l.cards) }));
}

/* ---------------------------------------------------------------------
   "NEEDS SAVING" MARKERS (the same idea as a binder's)
   --------------------------------------------------------------------- */

// When the list was last changed without Drive having the change yet
// (null if Drive is up to date)
export function listDirtyStamp(id: string): string | null {
  return storageGet(DIRTY_KEY_PREFIX + id);
}

// Clear the marker, but only if no newer change has happened since the
// save that just finished started
export function markListSaved(id: string, stamp: string): void {
  if (listDirtyStamp(id) === stamp) storageRemove(DIRTY_KEY_PREFIX + id);
}

/* ---------------------------------------------------------------------
   MAKING, RENAMING AND DELETING LISTS
   --------------------------------------------------------------------- */

// The next free name for a new list: "List 1", "List 2", ...
export function nextListName(): string {
  const lists = loadLists();
  const taken = new Set(lists.map((l) => l.name));
  let n = lists.length + 1;
  while (taken.has(`List ${n}`)) n++;
  return `List ${n}`;
}

// A new id for a list kept on this device only
export function newLocalListId(): string {
  return `local-list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// Put a new list at the end, with this id (its Drive file's id, or a
// local one) and name, these cards (often none) and its look (if one was picked)
export function addListToDevice(id: string, name: string, cards: ListCard[] = [], look: ListLook = {}) {
  saveLists([...loadLists(), { id, name, cards, ...lookFields(look) }]);
}

// "Save" in the List properties window: a new name and look (a blank name keeps the old one)
export function editList(id: string, changes: { name: string } & ListLook) {
  changeList(id, (l) => ({ id: l.id, name: changes.name.trim() || l.name, cards: l.cards, ...lookFields(changes) }));
}

// Give a list a new name (a blank name keeps the old one)
export function renameList(id: string, name: string) {
  const trimmed = name.trim();
  if (trimmed) changeList(id, (l) => ({ ...l, name: trimmed }));
}

// Forget a list on this device (its Drive file is dealt with separately)
export function forgetList(id: string) {
  saveLists(loadLists().filter((l) => l.id !== id));
  storageRemove(DIRTY_KEY_PREFIX + id);
}

// Clear every list's "needs saving" marker (used when this device's lists
// have just been made the same as Drive's, in either direction)
export function clearAllListDirty() {
  for (const key of storageKeys(DIRTY_KEY_PREFIX)) storageRemove(key);
}

// Forget every list on this device. Only "Reset phone memory" in Settings
// uses this: signing out keeps your lists.
export function forgetAllLists() {
  clearAllListDirty();
  storageRemove(LISTS_KEY);
}

/* ---------------------------------------------------------------------
   CARDS IN A LIST
   --------------------------------------------------------------------- */

// Add a card to the end of a list. A card already in the list (the same
// printing, foil or not) isn't added twice: returns false then.
export function addCardToList(id: string, card: ListCard): boolean {
  const list = findList(id);
  if (!list || list.cards.some((c) => sameEntry(c, card))) return false;
  return changeList(id, (l) => ({ ...l, cards: [...l.cards, card] }));
}

// Change how many copies of the card at this spot (0 is the first) a list
// has. One copy is saved as no count at all, the same as a binder's cards.
export function setListCardCount(id: string, index: number, count: number): boolean {
  return changeList(id, (l) => ({
    ...l,
    cards: l.cards.map((card, i) => {
      if (i !== index) return card;
      const next = { ...card };
      if (count > 1) next.count = count;
      else delete next.count;
      return next;
    }),
  }));
}

// Change one card of a list (its finish, language, condition: see
// cardEdit.ts). Returns false if there's no such list or card, or the device
// wouldn't save.
export function updateListCard(id: string, index: number, edit: CardEdit): boolean {
  const list = loadLists().find((l) => l.id === id);
  if (!list || !list.cards[index]) return false;
  return changeList(id, (l) => ({
    ...l,
    cards: l.cards.map((card, i) => (i === index ? applyEdit(card, edit) : card)),
  }));
}

// Save the details sorting needs (colors, type, rarity, mana value, release
// date: see cardDetails.ts) with the cards of a list that don't have them
// yet, from their printings (by "set/number" in lowercase). A card with no
// "price when added" (from before prices were recorded) gets today's price
// at the same time (see addedPrice.ts). Returns true if anything was filled in.
export function fillListDetails(id: string, printings: Map<string, ScryfallCard>, book?: PriceBook): boolean {
  const list = findList(id);
  if (!list) return false;
  let changed = false;
  const cards = list.cards.map((card) => {
    const print = printings.get(`${card.set}/${card.number}`.toLowerCase());
    if (!print) return card;
    const detailed = needsDetails(card) ? (withDetails(card, print) as ListCard) : card;
    const next = withAddedPrice(detailed, print, book);
    if (next !== card) changed = true;
    return next;
  });
  return changed && changeList(id, (l) => ({ ...l, cards }));
}

// Take the card at this spot (0 is the first) out of a list
// (Gives back false if the list could not be saved, so the caller can say so.)
export function removeCardFromList(id: string, index: number): boolean {
  return changeList(id, (l) => ({ ...l, cards: l.cards.filter((_, i) => i !== index) }));
}
