/* =====================================================================
   SHARE LINKS (a QR code to look at one binder, list or deck)
   The server keeps the links (see server/routes/shares.js). This file asks
   it to make or end one, and remembers which of your things are shared so
   a small badge can be drawn on them even without internet.
   A link is "live": it shows the thing as your account has it now, so
   changes appear there as soon as they have been saved to the account.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { Platform } from 'react-native';
import { apiRequest } from './api';
import { getServerUser, isServerSignedIn } from './session';
import { serverIdOf, syncQuietly } from './serverSync';
import { SITE_URL } from './site';
import { storageGet, storageSet } from './storage';

export type ShareKind = 'binder' | 'list' | 'deck';
// One share as the server tells it (itemId is the thing's id in the account, not on this device)
// (since: when it was shared, as the server writes a date; missing in what an older server sent)
type Share = { kind: ShareKind; itemId: string; token: string; since?: string };

/* ---------- remembering what is shared ---------- */

// Each account's shares are remembered under their own name
const key = () => `shares:${getServerUser()?.id ?? 'nobody'}`;

function read(): Share[] {
  try {
    const saved = JSON.parse(storageGet(key()) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// Screens that draw badges ask to be told when this changes
const listeners = new Set<() => void>();
let version = 0;

function write(shares: Share[]): void {
  storageSet(key(), JSON.stringify(shares));
  version += 1;
  listeners.forEach((listener) => listener());
}

export function onSharesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function sharesVersion(): number {
  return version;
}

/* ---------- asking and changing ---------- */

// The share for something on this device, or undefined when it isn't shared
function shareOf(kind: ShareKind, localId: string): Share | undefined {
  if (!isServerSignedIn()) return undefined;
  const serverId = serverIdOf(kind, localId);
  return read().find((share) => share.kind === kind && share.itemId === serverId);
}

// The link's secret part, or undefined when it isn't shared
export function tokenOf(kind: ShareKind, localId: string): string | undefined {
  return shareOf(kind, localId)?.token;
}

// When it was shared (milliseconds, for sorting), or undefined when it isn't shared
export function sharedSince(kind: ShareKind, localId: string): number | undefined {
  const share = shareOf(kind, localId);
  if (!share) return undefined;
  return Date.parse(share.since ?? '') || 0;
}

// Ask the server what is shared now (another device may have changed it). No internet: keep what we had.
export async function refreshShares(): Promise<void> {
  if (!isServerSignedIn()) return;
  try {
    write(await apiRequest<Share[]>('/shares'));
  } catch { /* keep what we had */ }
}

// Share it, and give back the link's secret part
export async function startSharing(kind: ShareKind, localId: string): Promise<string> {
  // The account needs an up-to-date copy first, since that is what visitors see
  const problem = await syncQuietly();
  const itemId = serverIdOf(kind, localId);
  if (!itemId) throw new Error(problem ?? 'This couldn\'t be saved to your account yet. Check your internet and try again.');
  const share = await apiRequest<Share>('/shares', { method: 'POST', body: { kind, itemId } });
  write([...read().filter((one) => !(one.kind === kind && one.itemId === itemId)), share]);
  return share.token;
}

// Stop sharing it: the QR code and link stop working
export async function stopSharing(kind: ShareKind, localId: string): Promise<void> {
  const itemId = serverIdOf(kind, localId);
  if (!itemId) return;
  await apiRequest(`/shares/${kind}/${itemId}`, { method: 'DELETE' });
  write(read().filter((one) => !(one.kind === kind && one.itemId === itemId)));
}

// The web address behind the QR code. On the website it is this same site (so it works while testing
// on a computer); in the phone app it is the real website.
export function shareUrl(token: string): string {
  const site = Platform.OS === 'web' ? `${window.location.origin}/` : SITE_URL;
  return `${site}share/${token}`;
}
