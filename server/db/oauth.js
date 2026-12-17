/* =====================================================================
   CHAT ASSISTANT SIGN-IN IN POSTGRES
   The one place that saves and reads the sign-in rows (chat apps, codes,
   connections and tokens; see the tables in schema.js and the small tools in
   utils/oauth.js). Rules that matter most:
   - Secrets (codes and tokens) are only ever saved as fingerprints.
   - A code works ONCE and only for the assistant and return address it was
     made for. A second try with a used code gets nothing.
   - A refresh token also works once. Using an old one again is a sign it
     was stolen, so the whole connection is cut off.
   - Listing and disconnecting are always filtered by the owner, so nobody
     can see or cut off someone else's connections.
   ===================================================================== */

import { and, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { db } from './client.js';
import { oauthClients, oauthCodes, oauthGrants, oauthTokens } from './schema.js';
import {
  ACCESS_LIFETIME, CODE_LIFETIME, REFRESH_LIFETIME, mcpResource, newClientId, newSecret, pkceMatches, sha256Hex,
} from '../utils/oauth.js';

// A chat app introduces itself: it gets an id, and we remember its name and its allowed return addresses
export async function registerClient(name, redirectUris) {
  const id = newClientId();
  await db().insert(oauthClients).values({ id, name, redirectUris });
  return { id, name, redirectUris };
}

// The chat app with this id (or null)
export async function findClient(id) {
  if (typeof id !== 'string' || id.length > 100) return null;
  const [row] = await db().select().from(oauthClients).where(eq(oauthClients.id, id)).limit(1);
  return row ?? null;
}

// Throw away what has run out (called now and then, so the tables never fill with old rows)
export async function cleanExpired() {
  const now = new Date();
  await db().delete(oauthCodes).where(lt(oauthCodes.expiresAt, now));
  await db().delete(oauthTokens).where(lt(oauthTokens.expiresAt, now));
}

// The person said yes: make a one-time code for this assistant. Only its fingerprint is saved.
export async function createCode({ user, client, redirectUri, codeChallenge, resource }) {
  const code = newSecret('wcode');
  await db().insert(oauthCodes).values({
    codeHash: sha256Hex(code), user, client, redirectUri, codeChallenge, resource, expiresAt: new Date(Date.now() + CODE_LIFETIME),
  });
  return code;
}

// Make a pair of tokens for a connection: one to use now, one to get the next pair later
async function issuePair(grantId) {
  const access = newSecret('wat');
  const refresh = newSecret('wrt');
  const now = Date.now();
  await db().insert(oauthTokens).values([
    { grant: grantId, kind: 'access', tokenHash: sha256Hex(access), expiresAt: new Date(now + ACCESS_LIFETIME) },
    { grant: grantId, kind: 'refresh', tokenHash: sha256Hex(refresh), expiresAt: new Date(now + REFRESH_LIFETIME) },
  ]);
  return { accessToken: access, refreshToken: refresh, expiresIn: Math.floor(ACCESS_LIFETIME / 1000) };
}

// The assistant hands in its code (and its PKCE secret). Everything must match, or it gets null.
// The code is used up FIRST (in one step, so two tries at once can't both win), then checked.
export async function exchangeCode({ code, clientId, redirectUri, verifier, resource }) {
  if (typeof code !== 'string' || code === '') return null;
  const [row] = await db().update(oauthCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(oauthCodes.codeHash, sha256Hex(code)), sql`${oauthCodes.usedAt} is null`, gt(oauthCodes.expiresAt, new Date())))
    .returning();
  if (!row) return null;
  if (row.client !== clientId || row.redirectUri !== redirectUri || row.resource !== (resource ?? row.resource)) return null;
  if (!pkceMatches(verifier, row.codeChallenge)) return null;
  // One connection per person and assistant: an older one for the same pair is replaced
  await db().delete(oauthGrants).where(and(eq(oauthGrants.user, row.user), eq(oauthGrants.client, row.client)));
  const [grant] = await db().insert(oauthGrants).values({ user: row.user, client: row.client, resource: row.resource }).returning();
  return issuePair(grant.id);
}

// The assistant swaps its refresh token for a new pair. A refresh token works once; showing a used one again
// cuts off the whole connection (it was probably copied).
export async function refreshTokens({ refreshToken, clientId }) {
  if (typeof refreshToken !== 'string' || refreshToken === '') return null;
  const hash = sha256Hex(refreshToken);
  const [found] = await db().select({ token: oauthTokens, grant: oauthGrants })
    .from(oauthTokens).innerJoin(oauthGrants, eq(oauthTokens.grant, oauthGrants.id))
    .where(and(eq(oauthTokens.tokenHash, hash), eq(oauthTokens.kind, 'refresh'))).limit(1);
  if (!found || found.grant.client !== clientId || found.token.expiresAt <= new Date()) return null;
  const [used] = await db().update(oauthTokens).set({ usedAt: new Date() })
    .where(and(eq(oauthTokens.id, found.token.id), sql`${oauthTokens.usedAt} is null`)).returning();
  if (!used) {
    await db().delete(oauthGrants).where(eq(oauthGrants.id, found.grant.id));
    return null;
  }
  // Only the newest pair is kept
  await db().delete(oauthTokens).where(and(eq(oauthTokens.grant, found.grant.id), eq(oauthTokens.kind, 'access')));
  return issuePair(found.grant.id);
}

// Who does this access token belong to? Null when it is unknown, out of date, or made for another address.
export async function verifyAccessToken(token) {
  if (typeof token !== 'string' || token === '' || token.length > 300) return null;
  const [found] = await db().select({ user: oauthGrants.user, grant: oauthGrants.id, client: oauthGrants.client })
    .from(oauthTokens).innerJoin(oauthGrants, eq(oauthTokens.grant, oauthGrants.id))
    .where(and(
      eq(oauthTokens.tokenHash, sha256Hex(token)),
      eq(oauthTokens.kind, 'access'),
      gt(oauthTokens.expiresAt, new Date()),
      eq(oauthGrants.resource, mcpResource()),
    )).limit(1);
  return found ?? null;
}

// The name of the chat app behind a connection ("Claude"), or '' when the connection is gone
export async function connectionName(grantId) {
  const [found] = await db().select({ name: oauthClients.name }).from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthGrants.client, oauthClients.id)).where(eq(oauthGrants.id, grantId)).limit(1);
  return found?.name ?? '';
}

// The assistant says "forget me" (RFC 7009): cut off the connection that token belongs to. Fine if unknown.
export async function revokeByToken(token) {
  if (typeof token !== 'string' || token === '' || token.length > 300) return;
  const [found] = await db().select({ grant: oauthTokens.grant }).from(oauthTokens).where(eq(oauthTokens.tokenHash, sha256Hex(token))).limit(1);
  if (found) await db().delete(oauthGrants).where(eq(oauthGrants.id, found.grant));
}

// The connections this person has allowed (newest first), as the Settings screen shows them
export async function listConnections(user) {
  const rows = await db().select({ id: oauthGrants.id, name: oauthClients.name, since: oauthGrants.createdAt })
    .from(oauthGrants).innerJoin(oauthClients, eq(oauthGrants.client, oauthClients.id))
    .where(eq(oauthGrants.user, user)).orderBy(desc(oauthGrants.createdAt));
  return rows;
}

// Cut off one of this person's connections at once. True if it was theirs.
export async function deleteConnection(user, id) {
  const gone = await db().delete(oauthGrants).where(and(eq(oauthGrants.user, user), eq(oauthGrants.id, id))).returning({ id: oauthGrants.id });
  return gone.length > 0;
}
