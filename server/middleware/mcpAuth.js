/* =====================================================================
   WHO IS ASKING THE CHAT DOOR?
   requireMcpToken checks the token a chat assistant sends to the chat door
   (/mcp). It is a DIFFERENT kind of token from the one the app uses
   (middleware/auth.js): it was made by the chat sign-in (routes/oauth.js),
   only works for the chat door, and is refused everywhere else. Likewise the
   app's login token is refused here.
   A request that fails gets 401 and a "WWW-Authenticate" header that points
   to our business card, which is how a chat assistant finds out where to send
   the person to sign in (the standard way).
   On success the request carries req.user = { id, sub } (the account that
   allowed the connection) and req.mcpGrant (the connection's id).
   ===================================================================== */

import { findUserById } from '../db/accounts.js';
import { verifyAccessToken } from '../db/oauth.js';
import { apiBase } from '../utils/oauth.js';

// The same answer for every failure, so nothing is revealed
function pleaseSignIn(res) {
  res.set('WWW-Authenticate', `Bearer resource_metadata="${apiBase()}/.well-known/oauth-protected-resource/mcp"`);
  return res.status(401).json({ error: 'Please connect your account' });
}

export async function requireMcpToken(req, res, next) {
  try {
    const parts = (req.headers.authorization ?? '').split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') return pleaseSignIn(res);
    const found = await verifyAccessToken(parts[1]);
    if (!found) return pleaseSignIn(res);
    // The account must still exist (deleting an account removes its connections, but check anyway)
    const account = await findUserById(found.user);
    if (!account) return pleaseSignIn(res);
    req.user = { id: found.user, sub: found.user };
    req.mcpGrant = found.grant;
    return next();
  } catch {
    return pleaseSignIn(res);
  }
}
