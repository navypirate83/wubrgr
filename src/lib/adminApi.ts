/* =====================================================================
   THE ADMIN PAGE'S REQUESTS TO THE SERVER
   Only an account with the Admin right can use these (the server refuses
   everyone else, whatever the app does). They are:
     - listPeople: everyone with an account, with their rights and when they last used it
     - setRights: change which of PRISM, AIScan and Admin a person has
     - deletePerson: delete a person and everything they own (the person's
       name has to be sent too: the page makes you type it)
     - getPersonUsage: how much room one person's cards take (the Storage box in their pop-up)
     - getHelpSearch / updateHelpSearch: the Help search's chunk count, and bringing it up to date now
     - getHealth: how the server is doing (the Health page)
     - getServices: are the database, Scryfall and file storage answering (the Services box on the Health page)
     - getChatActivity: the admin's OWN chat door activity lines, 100 at a time (the Chat activity page)
     - getGatekeeper: what the photo checker on the owner's computer found (the Gatekeeper page)
   The server also refuses to change or delete your own account, and to take
   down or delete the last Admin; its plain-English message comes back as the
   error. Plain TypeScript with no React in it.
   ===================================================================== */

import { apiRequest } from './api';
import type { ActivityLine } from './chatActivity';
import type { GateSummary } from './gatekeeper';

// The special rights an account can hold, in the order they are shown. An account can hold
// any mix of them (or none). Admin includes PRISM, AIScan and Trainer (and everything else).
export type Right = 'prism' | 'aiscan' | 'trainer' | 'admin';
export const RIGHTS: Right[] = ['prism', 'aiscan', 'trainer', 'admin'];

export type Person = {
  id: string;
  email: string;
  username: string;
  name: string;
  roles: Right[];         // the rights this account holds (an empty list = the normal app only)
  createdAt: string;      // when the account was made (as the server sends dates)
  lastAccessAt: string;   // when the account was last used (empty if the server has no record yet)
};

// What the server sends for one person
type ServerPerson = { _id: string; email: string; username?: string; name?: string; roles?: unknown; createdAt?: string; lastAccessAt?: string };

// The words for each right, shown on the page
export const RIGHTS_LABEL: Record<Right, string> = { prism: 'PRISM', aiscan: 'AIScan', trainer: 'Trainer', admin: 'Admin' };
export const RIGHTS_ABOUT: Record<Right, string> = {
  prism: 'The PRISM section.',
  aiscan: 'The AI art matching option in the scanner (it downloads the AI files).',
  trainer: 'The website scanner sends its unsure, corrected and "wrong" photos to the server, to train the scanner with.',
  admin: 'Everything: PRISM, AIScan and Trainer included, plus the Admin page.',
};

const PAGE = 100;       // the server sends at most 100 people at a time

// Everyone, oldest account first (several requests if there are more than 100 people)
export async function listPeople(): Promise<Person[]> {
  const people: Person[] = [];
  for (let page = 1; page <= 200; page++) {
    const batch = await apiRequest<ServerPerson[]>(`/admin/users?page=${page}&limit=${PAGE}`);
    for (const p of batch) {
      people.push({
        id: p._id,
        email: p.email,
        username: p.username ?? p.email,
        name: p.name?.trim() || p.username || p.email,
        // Keep only known rights (a missing or damaged list counts as none)
        roles: Array.isArray(p.roles) ? RIGHTS.filter((r) => (p.roles as unknown[]).includes(r)) : [],
        createdAt: p.createdAt ?? '',
        lastAccessAt: p.lastAccessAt ?? '',
      });
    }
    if (batch.length < PAGE) break;
  }
  return people;
}

// Replace someone's list of rights with a new one
export async function setRights(id: string, roles: Right[]): Promise<void> {
  await apiRequest(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { roles } });
}

// How much room one person's cards take: the same numbers as the bar at the top of their own Settings
// (numbers only; an admin never sees the cards themselves)
export type PersonUsage = { bytes: number; bytesLimit: number; cards: number };
export async function getPersonUsage(id: string): Promise<PersonUsage> {
  return apiRequest<PersonUsage>(`/admin/users/${encodeURIComponent(id)}/usage`);
}

// The Help search: how many chunks the database holds, and when it was last checked against the Help
export type HelpSearchStatus = { chunks: number; checkedAt: string | null };
export async function getHelpSearch(): Promise<HelpSearchStatus> {
  return apiRequest<HelpSearchStatus>('/admin/help-search');
}
// "Update search now": the same check that runs by itself at midnight UTC
export async function updateHelpSearch(): Promise<HelpSearchStatus & { changed: number; removed: number }> {
  return apiRequest<HelpSearchStatus & { changed: number; removed: number }>('/admin/help-search/update', { method: 'POST' });
}

// Delete a person and everything they own. "name" is what was typed to confirm.
export async function deletePerson(id: string, name: string): Promise<void> {
  await apiRequest(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', body: { name } });
}

// When an account was last used, in plain words: "just now", "5 min ago", "3 days ago", or
// "Not since tracking began" for an account that hasn't been used since the server started noting it.
// ("now" can be passed in so this can be checked with a made-up clock.)
export function lastAccessText(lastAccessAt: string, now: number = Date.now()): string {
  const then = new Date(lastAccessAt).getTime();
  if (!lastAccessAt || Number.isNaN(then)) return 'Not since tracking began';
  const minutes = Math.max(0, Math.floor((now - then) / 60000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(then).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// "Mar 2026" from a date the server sent (empty if there isn't one)
export function joinedText(createdAt: string): string {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

// How full the database is: megabytes used, of how many, and the percentage (the server works it out).
// Everybody's binders, lists and decks share this room, so an admin can see it filling up in good time.
export type Storage = { usedMb: number; limitMb: number; percent: number };
export async function getStorage(): Promise<Storage> {
  const reply = await apiRequest<Partial<Storage>>('/admin/storage');
  return { usedMb: Number(reply.usedMb) || 0, limitMb: Number(reply.limitMb) || 0, percent: Number(reply.percent) || 0 };
}


// HOW THE SERVER IS DOING (the Health page). The numbers come from the server's own count of the requests it
// has answered (see the server's utils/requestStats.js): only counts, nothing about who asked.
// "p95" means 95 out of 100 requests were faster than this. It is the top edge of a speed bucket (25, 50, 100,
// 200, 400, 800 or 1600 milliseconds), so it is an estimate; p95Open means even 1600 ms was beaten.
export type RangeId = '1h' | '24h' | '7d' | '30d';
export const RANGES: { id: RangeId; label: string }[] = [
  { id: '1h', label: 'Last hour' },
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
];
export type Health = {
  requests: number;
  requestsPerMin: number;
  errors: number;           // requests the server answered with a failure (500 or more)
  errorPercent: number;     // that, as a share of all requests
  p95Ms: number | null;     // null when there were no requests
  p95Open: boolean;
  slowest: { route: string; requests: number; avgMs: number; p95Ms: number | null; p95Open: boolean }[];
  recentErrors: { at: string; route: string; message: string }[];
};
export async function getHealth(range: RangeId): Promise<Health> {
  const reply = await apiRequest<Partial<Health>>(`/admin/health?range=${range}`);
  // Fill in anything missing, so the page never has to guess
  return {
    requests: Number(reply.requests) || 0,
    requestsPerMin: Number(reply.requestsPerMin) || 0,
    errors: Number(reply.errors) || 0,
    errorPercent: Number(reply.errorPercent) || 0,
    p95Ms: typeof reply.p95Ms === 'number' ? reply.p95Ms : null,
    p95Open: !!reply.p95Open,
    slowest: Array.isArray(reply.slowest) ? reply.slowest : [],
    recentErrors: Array.isArray(reply.recentErrors) ? reply.recentErrors : [],
  };
}


// ARE THE OUTSIDE THINGS ANSWERING? (the Services box on the Health page). The server asks the database, Scryfall's
// search and pictures, file storage and Commander Spellbook (the combo check) one tiny read-only question each (see the server's utils/serviceChecks.js).
// ok = fine, slow = answered but slowly, busy = answered but refusing us for now (a 429, Commander Spellbook's
// way of saying too many requests), down = no answer, off = not switched on on this server.
export type ServiceStatus = 'ok' | 'slow' | 'busy' | 'down' | 'off';
export type Service = { id: string; label: string; status: ServiceStatus; ms: number; detail: string | null };
export type Services = { checkedAt: string; overall: ServiceStatus; services: Service[] };
const STATUSES: ServiceStatus[] = ['ok', 'slow', 'busy', 'down', 'off'];
export async function getServices(): Promise<Services> {
  const reply = await apiRequest<Partial<Services>>('/admin/services');
  // Fill in anything missing, and treat a status we don't know as "down", so the page never has to guess
  const clean = (s: Partial<Service>): Service => ({
    id: String(s.id ?? ''),
    label: String(s.label ?? s.id ?? ''),
    status: STATUSES.includes(s.status as ServiceStatus) ? (s.status as ServiceStatus) : 'down',
    ms: Number(s.ms) || 0,
    detail: typeof s.detail === 'string' ? s.detail : null,
  });
  return {
    checkedAt: typeof reply.checkedAt === 'string' ? reply.checkedAt : '',
    overall: STATUSES.includes(reply.overall as ServiceStatus) ? (reply.overall as ServiceStatus) : 'down',
    services: Array.isArray(reply.services) ? reply.services.map(clean) : [],
  };
}

// The chat door's activity lines for the signed-in admin's own account, newest first, 100 at a time.
// "offset" is how many lines were already loaded; "more" says whether older ones are waiting.
export async function getChatActivity(offset = 0): Promise<{ lines: ActivityLine[]; more: boolean }> {
  return apiRequest<{ lines: ActivityLine[]; more: boolean }>(`/admin/chat-activity?limit=100&offset=${offset}`);
}

// The photo Gatekeeper's newest results
export function getGatekeeper(): Promise<GateSummary> {
  return apiRequest<GateSummary>('/admin/gatekeeper');
}
