/* =====================================================================
   WHAT A CHAT ASSISTANT MAY CHANGE
   A chat assistant (like Claude) can only LOOK at your collection, unless
   you switch deck editing on. The server keeps the switches (see
   server/routes/chatAccess.js); this file reads and flips them:
   - "Deck editing" for the whole account (off until you turn it on), and
     "let it make new decks"
   - each deck's own switch, its rules for chat (which cards may be added,
     and a budget), and the latest changes a chat assistant made to it
   - Undo: put a deck back to how it was before one of those changes
   Only this app can flip a switch: a chat assistant has no way to.
   What was last heard from the server is kept in memory (not on the
   device), so a badge can be drawn at once and nothing stale outlives the
   app being closed.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { apiRequest } from './api';
import { getServerUser, isServerSignedIn } from './session';
import { serverIdOf, syncQuietly } from './serverSync';

// Which cards a chat assistant may add to a deck
export type ChatPool = 'any' | 'owned' | 'binders';
// A deck's rules for chat. "binders" are binder ids in the account (not on this device).
// "freeBasics": basic lands may be added even when the pool doesn't hold them
export type ChatRules = { pool: ChatPool; binders: string[]; budget: number | null; freeBasics: boolean };
// One change a chat assistant made: what, which chat app, and when
export type ChatChange = { id: string; summary: string; madeBy: string; at: string };
// One deck's chat state ("id" is the deck's id in the account)
export type ChatDeck = { id: string; name: string; editable: boolean; madeByChat: boolean; rules: ChatRules; changes: ChatChange[] };
// Everything: the two account switches and every deck
export type ChatAccess = { deckEditing: boolean; newDecks: boolean; decks: ChatDeck[] };

/* ---------- what was last heard ---------- */

// (It is remembered with the account it belongs to, so it is never shown to the next person who logs in here.)
let known: ChatAccess | null = null;
let knownFor: string | undefined;
const listeners = new Set<() => void>();
let version = 0;

function keep(next: ChatAccess | null): void {
  known = next;
  knownFor = getServerUser()?.id;
  version += 1;
  listeners.forEach((listener) => listener());
}

export function onChatAccessChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function chatAccessVersion(): number {
  return version;
}

// What was last heard (null until the server has answered, or when signed out)
export function chatAccess(): ChatAccess | null {
  return isServerSignedIn() && knownFor === getServerUser()?.id ? known : null;
}

// One deck on this device: its chat state, or undefined (not in the account yet, or nothing heard)
export function chatDeckOf(localId: string): ChatDeck | undefined {
  const serverId = serverIdOf('deck', localId);
  return serverId ? chatAccess()?.decks.find((deck) => deck.id === serverId) : undefined;
}

// May a chat assistant change this deck right now? (Both switches must be on.)
export function chatCanEdit(localId: string): boolean {
  return Boolean(chatAccess()?.deckEditing && chatDeckOf(localId)?.editable);
}

/* ---------- asking and changing ---------- */

// Put one deck's new state into what is known
function keepDeck(deck: ChatDeck): void {
  if (!chatAccess() || !known) return;
  const has = known.decks.some((one) => one.id === deck.id);
  keep({ ...known, decks: has ? known.decks.map((one) => (one.id === deck.id ? deck : one)) : [...known.decks, deck] });
}

// Ask the server how things stand. Throws when it can't be reached.
export async function loadChatAccess(): Promise<ChatAccess> {
  const found = await apiRequest<ChatAccess>('/chat-access');
  keep(found);
  return found;
}

// The same, quietly: no internet (or an older server) just keeps what we had
export async function refreshChatAccess(): Promise<void> {
  if (!isServerSignedIn()) return;
  try { await loadChatAccess(); } catch { /* keep what we had */ }
}

// Flip an account switch
export async function setChatSwitches(changes: { deckEditing?: boolean; newDecks?: boolean }): Promise<void> {
  const now = await apiRequest<{ deckEditing: boolean; newDecks: boolean }>('/chat-access', { method: 'PUT', body: changes });
  keep({ decks: chatAccess()?.decks ?? [], ...now });
}

// Flip one deck's switch and/or set its rules, by the deck's id in the account
export async function setChatDeck(serverId: string, changes: { editable?: boolean; rules?: Partial<ChatRules> }): Promise<ChatDeck> {
  const deck = await apiRequest<ChatDeck>(`/chat-access/decks/${encodeURIComponent(serverId)}`, { method: 'PUT', body: changes });
  keepDeck(deck);
  return deck;
}

// The deck's id in the account, sending the deck up first if it has never been there.
// Throws a sentence to show when it can't be done.
export async function accountDeckId(localId: string): Promise<string> {
  let serverId = serverIdOf('deck', localId);
  if (!serverId) {
    const problem = await syncQuietly();
    serverId = serverIdOf('deck', localId);
    if (!serverId) throw new Error(problem ?? "This deck couldn't be saved to your account yet. Check your internet and try again.");
  }
  return serverId;
}

// Put a deck back to how it was before one of a chat assistant's changes. This device's own unsent changes are
// sent up first (so they are part of what the undo sees), and the deck is brought back down afterwards.
export async function undoChatChange(localId: string, changeId: string): Promise<void> {
  await syncQuietly();
  const serverId = await accountDeckId(localId);
  keepDeck(await apiRequest<ChatDeck>(`/chat-access/decks/${encodeURIComponent(serverId)}/undo`, { method: 'POST', body: { change: changeId } }));
  await syncQuietly();
}
