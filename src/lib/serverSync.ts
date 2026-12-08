/* =====================================================================
   KEEPING THIS DEVICE AND THE WUBRG'R SERVER THE SAME
   The device keeps the working copy of your binders, lists and decks (so the app
   works with no internet). When you're signed in, syncWithServer():
   1. SENDS what changed on this device. A binder or list that isn't on
      the server yet is created there (this is also how the binders you
      already had are moved up the first time you sign in).
   2. BRINGS DOWN what is on the server and not here: a binder made on
      another phone, or one whose cards changed there.
   3. If you deleted a binder or list here, it's deleted on the server.
      If it was deleted on another device, it's removed here (but only if
      you hadn't changed it since).
   How it knows what changed: after each sync it remembers a short
   "fingerprint" of every binder and list (a number worked out from its
   name, look and cards). A different fingerprint now means a change since
   the last sync. It also remembers each item's "version" time from the
   server, so a newer version from another device is noticed.
   If the same binder changed in both places, THIS device wins (the last
   device to sync keeps its changes). Nothing is ever deleted by guessing:
   a binder that is on the server but unknown here is brought down. The
   exception: a binder
   or list on the server with the same name AND exactly the same cards is
   the same one (for example after the browser's saved data was cleared),
   so it is linked up instead of copied. If the name matches but the cards
   differ (say the phone and the website each had their own "Red" before
   either was linked to the account), the app ASKS which to keep: combine
   them into one (see mergeCards.ts), keep this device's, or keep the
   account's. It is never copied as "Red 2" and never changed without an
   answer ("Decide later" leaves it alone until the app next opens). The
   links are kept for each account on this device, so logging out and in
   again is quick.
   Different page layouts aren't a problem either: the phone and the
   computer can each use their own (say 3 x 3 and 4 x 4, see pageLayout.ts),
   but the server keeps every card in ONE layout, the "account layout". On
   the way up each card's page and pocket are worked out in the account
   layout, and on the way down back into this device's. The order of the
   cards never changes, only how they're cut into pages. The fingerprints
   below are also taken in the account layout, so a window changing size
   (and the device's layout with it) is never mistaken for an edit.
   Having no internet isn't a problem: it just tries again later.
   Being stopped half way isn't a problem either (the phone app can be
   closed or sent to the background at any moment): the link to a new
   binder is saved the moment the server makes it, BEFORE its cards are
   sent, and again after every step. So the next sync carries on with
   the same binder on the server, and never starts a second copy.
   "Reset device memory" forgets the links too (forgetServerLinks), so the
   binders come back down from the server instead of looking deleted.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { lookFields, type ListLook } from './listLook';
import { apiRequest as sendRequest, isOffline } from './api';
import { makePacer } from './requestPacer';
import { accountLayout } from './pageLayout';
import { getServerUser, hasPrismAccess, isServerSignedIn } from './session';
import {
  DEFAULT_COVER, cleanCover, cleanPageCount, forgetBinder, freeBinderName, loadBinder, loadBinderList, newLocalBinderId,
  pocketKey, pocketsPerPage, relayoutCards, saveBinder, saveBinderList, setLocalMode, type Binder, type BinderCard, type BinderCards,
} from './binderStorage';
import {
  forgetList, loadLists, newLocalListId, saveLists, type CardList, type ListCard,
} from './listStorage';
import {
  forgetDeck, loadDecks, newLocalDeckId, saveDecks, type Deck, type DeckCard,
} from './deckStorage';
import { cleanDeckFormat } from './deckFormats';
import { bracketPart, cleanBracket } from './deckBrackets';
import { storageGet, storageKeys, storageRemove, storageSet } from './storage';
import { mergeBinderCards, mergeDeckCards, mergeListCards } from './mergeCards';
import { askMergeChoice, type MergeChoice } from './mergeChoice';
import { prismChangedSinceSync, syncPrism, type PrismLink } from './prismSync';
import { syncEnded, syncStarted } from './syncStatus';

/* ---------- what we remember between syncs ---------- */

// For one binder or list: its id on the server, its fingerprint when we
// last synced it, and the server's "version" time then
type Link = { serverId: string; fingerprint: string; version: string };
// (PRISM sets, for accounts that have them, are kept apart: see prismSync.ts)
type Memory = { binders: Record<string, Link>; lists: Record<string, Link>; decks: Record<string, Link>; prism: Record<string, PrismLink> };

// Each account has its own memory on this device, so logging out and in
// again (even as someone else in between) never mixes links up, and a
// later login doesn't have to compare and re-send everything
function memoryKey(): string {
  return `serverSync:${getServerUser()?.id ?? 'nobody'}`;
}

function readMemory(): Memory {
  try {
    const saved = JSON.parse(storageGet(memoryKey()) ?? 'null');
    if (saved && typeof saved === 'object') return { binders: saved.binders ?? {}, lists: saved.lists ?? {}, decks: saved.decks ?? {}, prism: saved.prism ?? {} };
  } catch { /* unreadable: start fresh */ }
  return { binders: {}, lists: {}, decks: {}, prism: {} };
}
function writeMemory(memory: Memory): void {
  storageSet(memoryKey(), JSON.stringify(memory));
}

// The id a binder, list or deck on this device has in the account (undefined until it has been sent there)
export function serverIdOf(kind: 'binder' | 'list' | 'deck', localId: string): string | undefined {
  const memory = readMemory();
  return { binder: memory.binders, list: memory.lists, deck: memory.decks }[kind][localId]?.serverId;
}

// Forget every account's links on this device (used by "Reset device
// memory"). Without this, the next sync would find links to binders that
// are no longer on the device and take that to mean "you deleted them",
// and delete them on the server.
export function forgetServerLinks(): void {
  for (const key of storageKeys('serverSync:')) storageRemove(key);
}

// Remembered once an account has been brought down to this device (the key
// starts like the links, so forgetServerLinks forgets this too)
const loadedKey = (account: string) => `serverSync:loaded:${account}`;

// Has the signed-in account been loaded here at least once?
export function accountLoaded(): boolean {
  const account = getServerUser()?.id;
  return account !== undefined && storageGet(loadedKey(account)) !== null;
}

// The fingerprint of a binder or list that was made on the server but whose
// cards haven't all been sent yet. It never matches, so the next sync sends them.
const NOT_SENT_YET = 'not-sent-yet';

// Binders and lists the person said "Decide later" to, until the app is
// closed (so the question isn't asked again at every sync, every few
// seconds): "binder:<id>", "list:<id>" or "deck:<id>"
const decidedLater = new Set<string>();

// "Do the same for the others": the answer to use for the rest of THIS
// sync. (Cleared at the start of every sync.)
let sameForOthers: { binder: MergeChoice | null; list: MergeChoice | null; deck: MergeChoice | null } = { binder: null, list: null, deck: null };

// Ask which version to keep (unless already answered for this one, or for
// all of them). Returns null for "Decide later".
async function decideMerge(
  kind: 'binder' | 'list' | 'deck', localId: string, name: string, device: number, account: number, combined: number,
): Promise<MergeChoice | null> {
  const id = `${kind}:${localId}`;
  if (decidedLater.has(id)) return null;
  const chosenForAll = sameForOthers[kind];
  if (chosenForAll) return chosenForAll;
  const answer = await askMergeChoice({ kind, name, device, account, combined });
  if (!answer.choice) {
    decidedLater.add(id);
    return null;
  }
  if (answer.forAll) sameForOthers[kind] = answer.choice;
  return answer.choice;
}

// A short number worked out from some text. The same text always gives
// the same number; a different text almost always a different one.
function fingerprintOf(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}:${hash}`;
}

/* ---------- turning cards into what the server wants, and back ---------- */

// What the server sends for a binder or list
type ServerItem = { _id: string; name: string; color?: string | null; cover?: string; pages?: number; nameLayout?: string; format?: string; bracket?: number | null; updatedAt: string };
type ServerCard = BinderCard & { page: number; pocket: number; manaCost?: string; typeLine?: string; zone?: 'side' | 'command' | 'maybe'; slot?: 0 | 1 };

// This device's cards in the account's layout (what the server stores),
// and back. The pockets are counted page by page, so each card keeps its
// place in the binder's order; only the page and pocket numbers change.
// (Nothing changes when the two layouts are the same.)
function toAccountLayout(cards: BinderCards): BinderCards {
  return relayoutCards(cards, pocketsPerPage(), pocketsPerPage(accountLayout()));
}
function fromAccountLayout(cards: BinderCards): BinderCards {
  return relayoutCards(cards, pocketsPerPage(accountLayout()), pocketsPerPage());
}

// One binder's cards on this device, in the account's layout
function deviceCards(id: string): BinderCards {
  return toAccountLayout(loadBinder(id));
}

// Keep cards that are in the account's layout on this device (in this
// device's layout)
function keepOnDevice(cards: BinderCards, id: string): void {
  saveBinder(fromAccountLayout(cards), id, { dirty: false });
}

// A card as the server stores it: the pocket becomes page and pocket numbers
function cardToServer(key: string, card: BinderCard): Record<string, unknown> {
  const [page, pocket] = key.split('-').map(Number);
  return { page, pocket, ...card };
}

// A card from the server, without the fields our app doesn't keep
function cardFromServer(card: ServerCard): BinderCard {
  const out: BinderCard = { name: card.name, set: card.set ?? '', number: card.number ?? '', face: card.face ?? 0, image: card.image };
  if (card.lang) out.lang = card.lang;
  if (card.count && card.count > 1) out.count = card.count;
  if (card.foil) out.foil = true;
  if (card.added) out.added = new Date(card.added).toISOString();
  if (card.extra && Object.keys(card.extra).length > 0) out.extra = card.extra;
  return out;
}

// The look of a binder, as the server wants it
// (The name layout is only part of it for a name written along the spine. "Front" is what a binder is without it, so
// binders from before the layouts existed look the same as ever, and nothing needs sending again for them.)
function detailsToServer(binder: Binder) {
  return { name: binder.name, color: binder.color ?? null, cover: binder.cover, pages: binder.pages, ...(binder.nameLayout === 'spine' ? { nameLayout: 'spine' } : {}) };
}
// What is sent when making or updating a binder: those details, with the layout always said outright (so a binder
// changed back to the front is changed back on the server too)
function bodyToServer(binder: Binder) {
  return { ...detailsToServer(binder), nameLayout: binder.nameLayout === 'spine' ? 'spine' : 'front' };
}

// The server answers 100 requests a minute per person. The sync keeps to
// 70, so a first big upload slows down instead of being refused, and the
// rest of the app still has room for its own requests.
const syncPacer = makePacer(70, 60000, (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

// Every request the sync sends goes through here: wait for its turn, then send
async function apiRequest<T = unknown>(path: string, options?: Parameters<typeof sendRequest>[1]): Promise<T> {
  await syncPacer.turn();
  return sendRequest<T>(path, options);
}

// An error that makes trying the next item pointless (no internet, signed
// out, or too many requests): the sync stops at once. Any other error (the
// server refusing one binder, say) only skips that item.
function stopsEverything(err: unknown): boolean {
  const status = (err as { status?: number }).status;
  return isOffline(err) || status === 401 || status === 429;
}

// Every page of a server list (the server sends at most 100 at a time)
async function getAll<T>(path: string): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page < 200; page++) {
    const batch = await apiRequest<T[]>(`${path}?page=${page}&limit=100`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

/* ---------- binders ---------- */

async function syncBinders(memory: Memory): Promise<void> {
  const onServer = await getAll<ServerItem>('/binders');
  const serverById = new Map(onServer.map((item) => [item._id, item]));
  const knownServerIds = new Set(Object.values(memory.binders).map((link) => link.serverId));
  // Server binders waiting for an answer ("Decide later"): they must not be
  // brought down as a second copy meanwhile
  const heldBack = new Set<string>();
  // The first problem with a single binder (the server refused it, say), told at the end
  let firstProblem: unknown;

  // 1. Every binder on this device: send it, or update it from the server
  for (const binder of [...loadBinderList()]) {
    // One binder the server refuses must not stop the others (or the lists
    // and decks): note the problem, carry on, and report it at the end
    try {
      // (In the account's layout, like everything compared or sent below)
      const cards = deviceCards(binder.id);
      const fingerprint = fingerprintOf([detailsToServer(binder), cards]);
      const link = memory.binders[binder.id];
      const remote = link ? serverById.get(link.serverId) : undefined;

      // Not on the server yet (new here, or deleted on the server)
      if (!remote) {
        // It was on the server before and nothing here has changed since:
        // it was deleted on another device, so remove it here too
        if (link && link.fingerprint === fingerprint) {
          forgetBinder(binder.id);
          delete memory.binders[binder.id];
          continue;
        }
        // Never linked, but the server already has a binder of this name
        // that no binder here is linked to? Then it is the same binder, as
        // far as we can tell. With exactly the same cards (after logging out
        // and in again, which forgets the links) just link them. With
        // different cards (two devices each had their own) combine them.
        const sameName = link ? undefined : findUnlinkedSameName(binder.name, onServer, memory.binders);
        if (sameName) {
          const theirCards = await downloadCards(`/binders/${sameName._id}/cards`);
          if (sameCards(cards, theirCards)) {
            await linkBinderTwin(binder, cards, sameName, memory);
          } else {
            const combinedCount = Object.keys(mergeBinderCards(cards, theirCards, pocketsPerPage(accountLayout())).cards).length;
            const choice = await decideMerge('binder', binder.id, binder.name, Object.keys(cards).length, Object.keys(theirCards).length, combinedCount);
            if (choice === 'combine') await mergeBinderWithServer(binder, cards, sameName, theirCards, memory);
            else if (choice === 'keep-device') await keepDeviceBinder(binder, cards, sameName, memory);
            else if (choice === 'keep-account') await pullBinder(binder.id, sameName, memory);
            else heldBack.add(sameName._id);
          }
          continue;
        }
        await createBinderOnServer(binder, cards, memory);
        continue;
      }

      const changedHere = !link || link.fingerprint !== fingerprint;
      const changedThere = remote.updatedAt !== link?.version;
      if (changedHere) {
        // This device wins (also when both changed)
        await pushBinder(binder, cards, remote._id, memory);
      } else if (changedThere) {
        await pullBinder(binder.id, remote, memory);
      }
    } catch (err) {
      if (stopsEverything(err)) throw err;
      firstProblem ??= err;
    }
  }

  // 2. Binders on the server this device has never seen: bring them down
  for (const remote of onServer) {
    if (knownServerIds.has(remote._id) || heldBack.has(remote._id)) continue;
    // (A binder just created above is already known)
    if (Object.values(memory.binders).some((link) => link.serverId === remote._id)) continue;
    await pullNewBinder(remote, memory);
  }

  // 3. Binders deleted on this device: delete them on the server
  const stillHere = new Set(loadBinderList().map((b) => b.id));
  for (const [localId, link] of Object.entries(memory.binders)) {
    if (stillHere.has(localId)) continue;
    await apiRequest(`/binders/${link.serverId}`, { method: 'DELETE' }).catch((err) => {
      // Already gone on the server is fine
      if ((err as { status?: number }).status !== 404) throw err;
    });
    delete memory.binders[localId];
  }

  // Everything that could be done has been done: now report a binder the server refused
  if (firstProblem) throw firstProblem;
}

// The same text for the same card, whatever order its fields were written
// in (so two copies of one card always compare as equal)
function stableText(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v);
}

// Do two binders hold exactly the same cards in the same pockets?
// (Ours is first turned into the shape the server gives back.)
function sameCards(mine: BinderCards, theirs: BinderCards): boolean {
  const keys = Object.keys(mine);
  if (keys.length !== Object.keys(theirs).length) return false;
  return keys.every((key) => {
    const other = theirs[key];
    if (!other) return false;
    const mineAsServerSendsIt = cardFromServer(cardToServer(key, mine[key]) as unknown as ServerCard);
    return stableText(mineAsServerSendsIt) === stableText(other);
  });
}

// A binder or list on the server with this name (capital letters don't
// matter) that nothing on this device is linked to yet. Returns nothing if
// there isn't one.
function findUnlinkedSameName(name: string, onServer: ServerItem[], links: Record<string, Link>): ServerItem | undefined {
  const linked = new Set(Object.values(links).map((link) => link.serverId));
  return onServer.find((remote) => !linked.has(remote._id) && remote.name.toLowerCase() === name.toLowerCase());
}

// "Keep this device's": this device's binder replaces the account's copy.
// The link is saved before the send, as always.
async function keepDeviceBinder(binder: Binder, cards: BinderCards, remote: ServerItem, memory: Memory): Promise<void> {
  memory.binders[binder.id] = { serverId: remote._id, fingerprint: NOT_SENT_YET, version: '' };
  writeMemory(memory);
  await pushBinder(binder, cards, remote._id, memory);
}

// Combine this device's binder with the same-named one on the server (the
// cards of both, see mergeCards.ts), keep the result here, and send it so
// both sides match. The link is saved before the send, as always.
async function mergeBinderWithServer(binder: Binder, cards: BinderCards, remote: ServerItem, theirCards: BinderCards, memory: Memory): Promise<void> {
  const { cards: merged, pagesNeeded } = mergeBinderCards(cards, theirCards, pocketsPerPage(accountLayout()));
  const combined: Binder = {
    ...binder,
    name: remote.name,
    color: remote.color ?? binder.color ?? null,
    cover: cleanCover(remote.cover) || binder.cover,
    pages: Math.max(cleanPageCount(remote.pages), cleanPageCount(binder.pages), pagesNeeded),
    ...(remote.nameLayout === 'spine' || binder.nameLayout === 'spine' ? { nameLayout: 'spine' as const } : { nameLayout: undefined }),
  };
  keepOnDevice(merged, binder.id);
  saveBinderList(loadBinderList().map((b) => (b.id === binder.id ? combined : b)));
  memory.binders[binder.id] = { serverId: remote._id, fingerprint: NOT_SENT_YET, version: '' };
  writeMemory(memory);
  await pushBinder(combined, merged, remote._id, memory);
}

// Link a binder to its twin on the server. The cards are already the same,
// so nothing is sent unless the look (name, color, cover, pages) differs.
async function linkBinderTwin(binder: Binder, cards: BinderCards, twin: ServerItem, memory: Memory): Promise<void> {
  const sameLook = stableText(detailsToServer(withDetails(binder, twin))) === stableText(detailsToServer(binder));
  if (!sameLook) {
    await pushBinder(binder, cards, twin._id, memory);
    return;
  }
  memory.binders[binder.id] = { serverId: twin._id, fingerprint: fingerprintOf([detailsToServer(binder), cards]), version: twin.updatedAt };
  writeMemory(memory);
}

// Make a binder on the server, then send its cards. If the name is taken
// there, a number is added to the name (here too), so nothing is overwritten.
async function createBinderOnServer(binder: Binder, cards: BinderCards, memory: Memory): Promise<void> {
  let details = bodyToServer(binder);
  let created: ServerItem;
  try {
    created = await apiRequest<ServerItem>('/binders', { method: 'POST', body: details });
  } catch (err) {
    if ((err as { status?: number }).status !== 409) throw err;
    const taken = new Set((await getAll<ServerItem>('/binders')).map((item) => item.name.toLowerCase()));
    let n = 2;
    let name = binder.name;
    while (taken.has(name.toLowerCase())) name = `${binder.name.slice(0, 40 - String(n).length - 1)} ${n++}`;
    details = { ...details, name };
    created = await apiRequest<ServerItem>('/binders', { method: 'POST', body: details });
    binder = { ...binder, name };
    saveBinderList(loadBinderList().map((b) => (b.id === binder.id ? binder : b)));
  }
  // Remember the link NOW, before the cards are sent. If the app is stopped
  // during the upload, the next sync sees this link and carries on with the
  // same binder instead of making a second one.
  memory.binders[binder.id] = { serverId: created._id, fingerprint: NOT_SENT_YET, version: '' };
  writeMemory(memory);
  await pushBinder(binder, cards, created._id, memory);
}

// Send a binder's details and cards, then remember how it looked
async function pushBinder(binder: Binder, cards: BinderCards, serverId: string, memory: Memory): Promise<void> {
  await apiRequest(`/binders/${serverId}`, { method: 'PUT', body: bodyToServer(binder) });
  await apiRequest(`/binders/${serverId}/cards`, {
    method: 'PUT',
    body: { cards: Object.entries(cards).map(([key, card]) => cardToServer(key, card)) },
  });
  const after = await apiRequest<ServerItem>(`/binders/${serverId}`);
  memory.binders[binder.id] = {
    serverId,
    fingerprint: fingerprintOf([detailsToServer(binder), cards]),
    version: after.updatedAt,
  };
  writeMemory(memory);
}

// Bring a changed binder's details and cards down over the device's copy
async function pullBinder(localId: string, remote: ServerItem, memory: Memory): Promise<void> {
  const cards = await downloadCards(`/binders/${remote._id}/cards`);
  keepOnDevice(cards, localId);
  const list = loadBinderList().map((b) => (b.id === localId ? withDetails(b, remote) : b));
  saveBinderList(list);
  const updated = list.find((b) => b.id === localId)!;
  memory.binders[localId] = { serverId: remote._id, fingerprint: fingerprintOf([detailsToServer(updated), cards]), version: remote.updatedAt };
  writeMemory(memory);
}

// Bring a binder this device has never seen down as a new binder
async function pullNewBinder(remote: ServerItem, memory: Memory): Promise<void> {
  const cards = await downloadCards(`/binders/${remote._id}/cards`);
  const id = newLocalBinderId();
  const binder: Binder = { ...withDetails({ id, name: freeBinderName(remote.name), color: null, cover: '', pages: 0 }, remote), name: freeBinderName(remote.name) };
  keepOnDevice(cards, id);
  saveBinderList([...loadBinderList(), binder]);
  memory.binders[id] = { serverId: remote._id, fingerprint: fingerprintOf([detailsToServer(binder), cards]), version: remote.updatedAt };
  writeMemory(memory);
}

// A binder's details taken from what the server says (checked on the way in)
function withDetails(binder: Binder, remote: ServerItem): Binder {
  return {
    ...binder,
    name: remote.name,
    color: remote.color ?? null,
    cover: cleanCover(remote.cover),
    pages: cleanPageCount(remote.pages),
    // ("front" is kept as no layout at all, the same as a binder that never chose)
    ...(remote.nameLayout === 'spine' ? { nameLayout: 'spine' as const } : { nameLayout: undefined }),
  };
}

// A binder's cards from the server (in the account's layout, which is how
// the server stores them: use keepOnDevice to put them on this device)
async function downloadCards(path: string): Promise<BinderCards> {
  const cards: BinderCards = {};
  for (const card of await apiRequest<ServerCard[]>(path)) {
    cards[pocketKey(card.page, card.pocket)] = cardFromServer(card);
  }
  return cards;
}

/* ---------- lists ---------- */

async function syncLists(memory: Memory): Promise<void> {
  const onServer = await getAll<ServerItem>('/lists');
  const serverById = new Map(onServer.map((item) => [item._id, item]));
  let lists = loadLists();
  // Server lists waiting for an answer ("Decide later"): not to be brought
  // down as a second copy meanwhile
  const heldBack = new Set<string>();

  // 1. Every list on this device
  for (const list of [...lists]) {
    const fingerprint = listFingerprint(list.name, list.cards, list);
    const link = memory.lists[list.id];
    const remote = link ? serverById.get(link.serverId) : undefined;

    if (!remote) {
      if (link && link.fingerprint === fingerprint) {
        // Deleted on another device and unchanged here: remove it here
        lists = lists.filter((l) => l.id !== list.id);
        forgetList(list.id);
        delete memory.lists[list.id];
        continue;
      }
      // Never linked, but the server already has a list of this name that
      // nothing here is linked to? Same list: with the same cards just
      // link them; with different cards combine them (see mergeCards.ts).
      const sameName = link ? undefined : findUnlinkedSameName(list.name, onServer, memory.lists);
      if (sameName) {
        const theirCards = (await apiRequest<ServerCard[]>(`/lists/${sameName._id}/cards`)).map(listCardFromServer);
        const sameLook = JSON.stringify(lookFields(list)) === JSON.stringify(lookAfterPull(sameName, list));
        if (sameListCards(list.cards, theirCards) && sameName.name === list.name && sameLook) {
          // Exactly the same name and cards: just link them, nothing to send
          memory.lists[list.id] = { serverId: sameName._id, fingerprint, version: sameName.updatedAt };
          writeMemory(memory);
          continue;
        }
        const combinedCards = mergeListCards(list.cards, theirCards);
        // The same cards (only the name's capital letters differ): nothing
        // to decide. Otherwise ask which version to keep.
        const choice = sameListCards(list.cards, theirCards)
          ? 'combine'
          : await decideMerge('list', list.id, list.name, list.cards.length, theirCards.length, combinedCards.length);
        if (choice === 'combine') {
          // This device's look if it has one, otherwise the account's
          const combined: CardList = { ...(Object.keys(lookFields(list)).length > 0 ? {} : lookAfterPull(sameName, list)), ...list, name: sameName.name, cards: combinedCards };
          lists = lists.map((l) => (l.id === list.id ? combined : l));
          saveLists(loadLists().map((l) => (l.id === list.id ? combined : l)));
          memory.lists[list.id] = { serverId: sameName._id, fingerprint: NOT_SENT_YET, version: '' };
          writeMemory(memory);
          await pushList(combined, sameName._id, memory);
        } else if (choice === 'keep-device') {
          memory.lists[list.id] = { serverId: sameName._id, fingerprint: NOT_SENT_YET, version: '' };
          writeMemory(memory);
          await pushList(list, sameName._id, memory);
        } else if (choice === 'keep-account') {
          await pullList(list.id, sameName, memory);
        } else {
          heldBack.add(sameName._id);
        }
        continue;
      }
      const target = await createListOnServer(list);
      // Remember the link before the cards are sent (see createBinderOnServer)
      memory.lists[list.id] = { serverId: target._id, fingerprint: NOT_SENT_YET, version: '' };
      writeMemory(memory);
      await pushList(list, target._id, memory);
      continue;
    }

    const changedHere = !link || link.fingerprint !== fingerprint;
    const changedThere = remote.updatedAt !== link?.version;
    if (changedHere) await pushList(list, remote._id, memory);
    else if (changedThere) await pullList(list.id, remote, memory);
  }

  // 2. Lists on the server this device has never seen
  const known = new Set(Object.values(memory.lists).map((link) => link.serverId));
  for (const remote of onServer) {
    if (known.has(remote._id) || heldBack.has(remote._id)) continue;
    const cards = await apiRequest<ServerCard[]>(`/lists/${remote._id}/cards`);
    const id = newLocalListId();
    const added: CardList = { id, name: uniqueListName(remote.name), cards: cards.map(listCardFromServer), ...lookAfterPull(remote, {}) };
    saveLists([...loadLists(), added]);
    memory.lists[id] = { serverId: remote._id, fingerprint: listFingerprint(added.name, added.cards, added), version: remote.updatedAt };
    writeMemory(memory);
  }

  // 3. Lists deleted on this device
  const stillHere = new Set(loadLists().map((l) => l.id));
  for (const [localId, link] of Object.entries(memory.lists)) {
    if (stillHere.has(localId)) continue;
    await apiRequest(`/lists/${link.serverId}`, { method: 'DELETE' }).catch((err) => {
      if ((err as { status?: number }).status !== 404) throw err;
    });
    delete memory.lists[localId];
  }
}

// The "fingerprint" of a list, used to tell whether it changed here since the last sync. A plain
// look adds nothing, so lists saved before looks existed are not all taken to have changed.
function listFingerprint(name: string, cards: ListCard[], look: ListLook): string {
  const fields = lookFields(look);
  return Object.keys(fields).length > 0 ? fingerprintOf([name, cards, fields]) : fingerprintOf([name, cards]);
}

// What is sent to the server about a list itself (all of it, so taking a symbol off is sent too)
function listDetails(list: CardList) {
  const look = lookFields(list);
  return { name: list.name, color: look.color ?? null, cover: look.cover ?? DEFAULT_COVER, nameLayout: look.nameLayout ?? 'front' };
}

// The look to keep after bringing a list down: the server's, or this device's if the server doesn't
// know about looks (it hasn't been updated yet)
function lookAfterPull(remote: ServerItem, mine: ListLook): ListLook {
  return lookFields(remote.cover === undefined ? mine : (remote as ListLook));
}

// A list card from the server
function listCardFromServer(card: ServerCard): ListCard {
  return { ...cardFromServer(card), manaCost: card.manaCost ?? '', typeLine: card.typeLine ?? '' };
}

// A list name not already used on this device
function uniqueListName(name: string): string {
  const taken = new Set(loadLists().map((l) => l.name.toLowerCase()));
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} ${n}`;
  return candidate;
}

// Do two lists hold the same cards (in any order)?
function sameListCards(mine: ListCard[], theirs: ListCard[]): boolean {
  const text = (cards: ListCard[]) =>
    cards.map((card) => stableText(listCardFromServer(card as unknown as ServerCard))).sort().join('|');
  return mine.length === theirs.length && text(mine) === text(theirs);
}

// Make a list on the server (a number is added to the name if it's taken)
async function createListOnServer(list: CardList): Promise<ServerItem> {
  try {
    return await apiRequest<ServerItem>('/lists', { method: 'POST', body: listDetails(list) });
  } catch (err) {
    if ((err as { status?: number }).status !== 409) throw err;
    const taken = new Set((await getAll<ServerItem>('/lists')).map((item) => item.name.toLowerCase()));
    let n = 2;
    let name = list.name;
    while (taken.has(name.toLowerCase())) name = `${list.name} ${n++}`;
    saveLists(loadLists().map((l) => (l.id === list.id ? { ...l, name } : l)));
    return apiRequest<ServerItem>('/lists', { method: 'POST', body: listDetails({ ...list, name }) });
  }
}

async function pushList(list: CardList, serverId: string, memory: Memory): Promise<void> {
  const current = loadLists().find((l) => l.id === list.id) ?? list;
  await apiRequest(`/lists/${serverId}`, { method: 'PUT', body: listDetails(current) });
  await apiRequest(`/lists/${serverId}/cards`, { method: 'PUT', body: { cards: current.cards } });
  const after = await apiRequest<ServerItem>(`/lists/${serverId}`);
  memory.lists[list.id] = { serverId, fingerprint: listFingerprint(current.name, current.cards, current), version: after.updatedAt };
  writeMemory(memory);
}

async function pullList(localId: string, remote: ServerItem, memory: Memory): Promise<void> {
  const cards = (await apiRequest<ServerCard[]>(`/lists/${remote._id}/cards`)).map(listCardFromServer);
  const before = loadLists().find((l) => l.id === localId);
  const look = lookAfterPull(remote, before ?? {});
  const lists = loadLists().map((l) => (l.id === localId ? { id: l.id, name: remote.name, cards, ...look } : l));
  saveLists(lists);
  memory.lists[localId] = { serverId: remote._id, fingerprint: listFingerprint(remote.name, cards, look), version: remote.updatedAt };
  writeMemory(memory);
}

/* ---------- decks ---------- */

// The same steps as the lists (see syncLists), for decks: a deck also has a
// format, and each card is in the main deck, the sideboard or the command zone.
async function syncDecks(memory: Memory): Promise<void> {
  // A server that doesn't have decks yet (it hasn't been updated): leave the
  // decks on this device for now, without an error
  let onServer: ServerItem[];
  try {
    onServer = await getAll<ServerItem>('/decks');
  } catch (err) {
    if ((err as { status?: number }).status === 404) return;
    throw err;
  }
  const serverById = new Map(onServer.map((item) => [item._id, item]));
  let decks = loadDecks();
  // Server decks waiting for an answer ("Decide later"): not to be brought
  // down as a second copy meanwhile
  const heldBack = new Set<string>();

  // 1. Every deck on this device
  for (const deck of [...decks]) {
    const fingerprint = fingerprintOf([deck.name, deck.format, deck.cards, ...bracketPart(deck.bracket)]);
    const link = memory.decks[deck.id];
    const remote = link ? serverById.get(link.serverId) : undefined;

    if (!remote) {
      if (link && link.fingerprint === fingerprint) {
        // Deleted on another device and unchanged here: remove it here
        decks = decks.filter((d) => d.id !== deck.id);
        forgetDeck(deck.id);
        delete memory.decks[deck.id];
        continue;
      }
      // Never linked, but the server already has a deck of this name that
      // nothing here is linked to? Same deck: with the same cards just
      // link them; with different cards combine them (see mergeCards.ts).
      const sameName = link ? undefined : findUnlinkedSameName(deck.name, onServer, memory.decks);
      if (sameName) {
        const theirCards = (await apiRequest<ServerCard[]>(`/decks/${sameName._id}/cards`)).map(deckCardFromServer);
        if (sameDeckCards(deck.cards, theirCards) && sameName.name === deck.name && cleanDeckFormat(sameName.format) === deck.format) {
          // Exactly the same name, format and cards: just link them, nothing to send
          memory.decks[deck.id] = { serverId: sameName._id, fingerprint, version: sameName.updatedAt };
          writeMemory(memory);
          continue;
        }
        const combinedCards = mergeDeckCards(deck.cards, theirCards);
        // The same cards (only the name's capital letters or the format differ):
        // nothing to decide. Otherwise ask which version to keep.
        const choice = sameDeckCards(deck.cards, theirCards)
          ? 'combine'
          : await decideMerge('deck', deck.id, deck.name, deck.cards.length, theirCards.length, combinedCards.length);
        if (choice === 'combine') {
          const combined: Deck = { ...deck, name: sameName.name, cards: combinedCards };
          decks = decks.map((d) => (d.id === deck.id ? combined : d));
          saveDecks(loadDecks().map((d) => (d.id === deck.id ? combined : d)));
          memory.decks[deck.id] = { serverId: sameName._id, fingerprint: NOT_SENT_YET, version: '' };
          writeMemory(memory);
          await pushDeck(combined, sameName._id, memory);
        } else if (choice === 'keep-device') {
          memory.decks[deck.id] = { serverId: sameName._id, fingerprint: NOT_SENT_YET, version: '' };
          writeMemory(memory);
          await pushDeck(deck, sameName._id, memory);
        } else if (choice === 'keep-account') {
          await pullDeck(deck.id, sameName, memory);
        } else {
          heldBack.add(sameName._id);
        }
        continue;
      }
      const target = await createDeckOnServer(deck);
      // Remember the link before the cards are sent (see createBinderOnServer)
      memory.decks[deck.id] = { serverId: target._id, fingerprint: NOT_SENT_YET, version: '' };
      writeMemory(memory);
      await pushDeck(deck, target._id, memory);
      continue;
    }

    const changedHere = !link || link.fingerprint !== fingerprint;
    const changedThere = remote.updatedAt !== link?.version;
    if (changedHere) await pushDeck(deck, remote._id, memory);
    else if (changedThere) await pullDeck(deck.id, remote, memory);
  }

  // 2. Decks on the server this device has never seen
  const known = new Set(Object.values(memory.decks).map((link) => link.serverId));
  for (const remote of onServer) {
    if (known.has(remote._id) || heldBack.has(remote._id)) continue;
    const cards = await apiRequest<ServerCard[]>(`/decks/${remote._id}/cards`);
    const id = newLocalDeckId();
    const bracket = cleanBracket(remote.bracket);
    const added: Deck = { id, name: uniqueDeckName(remote.name), format: cleanDeckFormat(remote.format), ...(bracket !== undefined && { bracket }), cards: cards.map(deckCardFromServer) };
    saveDecks([...loadDecks(), added]);
    memory.decks[id] = { serverId: remote._id, fingerprint: fingerprintOf([added.name, added.format, added.cards, ...bracketPart(bracket)]), version: remote.updatedAt };
    writeMemory(memory);
  }

  // 3. Decks deleted on this device
  const stillHere = new Set(loadDecks().map((d) => d.id));
  for (const [localId, link] of Object.entries(memory.decks)) {
    if (stillHere.has(localId)) continue;
    await apiRequest(`/decks/${link.serverId}`, { method: 'DELETE' }).catch((err) => {
      if ((err as { status?: number }).status !== 404) throw err;
    });
    delete memory.decks[localId];
  }
}

// A deck card from the server: a list card, and where it is kept
function deckCardFromServer(card: ServerCard): DeckCard {
  const out: DeckCard = listCardFromServer(card);
  if (card.zone === 'side' || card.zone === 'command' || card.zone === 'maybe') out.zone = card.zone;
  if (card.zone === 'command' && (card.slot === 0 || card.slot === 1)) out.slot = card.slot;
  return out;
}

// A deck name not already used on this device
function uniqueDeckName(name: string): string {
  const taken = new Set(loadDecks().map((d) => d.name.toLowerCase()));
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} ${n}`;
  return candidate;
}

// Do two decks hold the same cards (in any order)?
function sameDeckCards(mine: DeckCard[], theirs: DeckCard[]): boolean {
  const text = (cards: DeckCard[]) =>
    cards.map((card) => stableText(deckCardFromServer(card as unknown as ServerCard))).sort().join('|');
  return mine.length === theirs.length && text(mine) === text(theirs);
}

// Make a deck on the server (a number is added to the name if it's taken)
async function createDeckOnServer(deck: Deck): Promise<ServerItem> {
  try {
    return await apiRequest<ServerItem>('/decks', { method: 'POST', body: { name: deck.name, format: deck.format, bracket: deck.bracket ?? null } });
  } catch (err) {
    if ((err as { status?: number }).status !== 409) throw err;
    const taken = new Set((await getAll<ServerItem>('/decks')).map((item) => item.name.toLowerCase()));
    let n = 2;
    let name = deck.name;
    while (taken.has(name.toLowerCase())) name = `${deck.name} ${n++}`;
    saveDecks(loadDecks().map((d) => (d.id === deck.id ? { ...d, name } : d)));
    return apiRequest<ServerItem>('/decks', { method: 'POST', body: { name, format: deck.format, bracket: deck.bracket ?? null } });
  }
}

async function pushDeck(deck: Deck, serverId: string, memory: Memory): Promise<void> {
  const current = loadDecks().find((d) => d.id === deck.id) ?? deck;
  await apiRequest(`/decks/${serverId}`, { method: 'PUT', body: { name: current.name, format: current.format, bracket: current.bracket ?? null } });
  await apiRequest(`/decks/${serverId}/cards`, { method: 'PUT', body: { cards: current.cards } });
  const after = await apiRequest<ServerItem>(`/decks/${serverId}`);
  memory.decks[deck.id] = { serverId, fingerprint: fingerprintOf([current.name, current.format, current.cards, ...bracketPart(current.bracket)]), version: after.updatedAt };
  writeMemory(memory);
}

async function pullDeck(localId: string, remote: ServerItem, memory: Memory): Promise<void> {
  const cards = (await apiRequest<ServerCard[]>(`/decks/${remote._id}/cards`)).map(deckCardFromServer);
  const format = cleanDeckFormat(remote.format);
  const bracket = cleanBracket(remote.bracket);
  const decks = loadDecks().map((d) => (d.id === localId ? { ...d, name: remote.name, format, bracket, cards } : d));
  saveDecks(decks);
  memory.decks[localId] = { serverId: remote._id, fingerprint: fingerprintOf([remote.name, format, cards, ...bracketPart(bracket)]), version: remote.updatedAt };
  writeMemory(memory);
}

/* ---------- running a sync ---------- */

// Is a sync running right now? (A second request waits for the same one.)
let running: Promise<void> | null = null;

// Make the device and the server match, as described at the top.
// Throws if the server can't be reached (callers use syncQuietly).
export function syncWithServer(): Promise<void> {
  if (!isServerSignedIn()) return Promise.resolve();
  if (!running) {
    running = (async () => {
      const memory = readMemory();
      // Whose sync this is, and whether it got to the end (the screens follow along)
      const account = getServerUser()?.id ?? 'nobody';
      let failed = true;
      syncStarted();
      // "Do the same for the others" lasts for one sync only
      sameForOthers = { binder: null, list: null, deck: null };
      // The app's screens work from the device's copy: make sure the
      // binders show even though nobody "signed in with Google"
      setLocalMode(true);
      try {
        // Binders, lists and decks are synced one after the other. If one
        // part fails for its own reason (the server refused a binder), the
        // others still go ahead and the problem is reported at the end. No
        // internet, being signed out or too many requests stop everything.
        let firstProblem: unknown;
        for (const part of [() => syncBinders(memory), () => syncLists(memory), () => syncDecks(memory)]) {
          try {
            await part();
          } catch (err) {
            if (stopsEverything(err)) throw err;
            firstProblem ??= err;
          }
        }
        if (firstProblem) throw firstProblem;
        // Binders, lists and decks are all here now
        storageSet(loadedKey(account), '1');
        // PRISM sets come last, since they refer to decks (only for accounts that have PRISM)
        if (hasPrismAccess()) await syncPrism(memory);
        failed = false;
      } finally {
        // Remember how far we got, even if something failed half way
        writeMemory(memory);
        syncEnded(account, failed);
      }
    })().finally(() => { running = null; });
  }
  return running;
}

// Sync, but never throw: no internet just means "later". Returns an
// error message for anything else, or null if all went well.
export async function syncQuietly(): Promise<string | null> {
  try {
    await syncWithServer();
    return null;
  } catch (err) {
    return isOffline(err) ? null : (err as Error).message;
  }
}

// Has anything on this device changed since the last sync? (Cheap: no
// internet needed.) Used to sync soon after you make a change.
export function changedSinceSync(): boolean {
  const memory = readMemory();
  for (const binder of loadBinderList()) {
    const link = memory.binders[binder.id];
    if (!link || link.fingerprint !== fingerprintOf([detailsToServer(binder), deviceCards(binder.id)])) return true;
  }
  for (const list of loadLists()) {
    const link = memory.lists[list.id];
    if (!link || link.fingerprint !== listFingerprint(list.name, list.cards, list)) return true;
  }
  for (const deck of loadDecks()) {
    const link = memory.decks[deck.id];
    if (!link || link.fingerprint !== fingerprintOf([deck.name, deck.format, deck.cards, ...bracketPart(deck.bracket)])) return true;
  }
  const hereBinders = new Set(loadBinderList().map((b) => b.id));
  const hereLists = new Set(loadLists().map((l) => l.id));
  const hereDecks = new Set(loadDecks().map((d) => d.id));
  return Object.keys(memory.binders).some((id) => !hereBinders.has(id))
    || Object.keys(memory.lists).some((id) => !hereLists.has(id))
    || Object.keys(memory.decks).some((id) => !hereDecks.has(id))
    || (hasPrismAccess() && prismChangedSinceSync(memory));
}
