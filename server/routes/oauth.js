/* =====================================================================
   CHAT ASSISTANT SIGN-IN ROUTES (OAuth)
   How a chat assistant (like Claude) is allowed to read someone's
   collection without ever seeing their password. The steps:
   1. The assistant reads our "business card" pages (discoveryRouter below)
      to learn where everything is.
   2. It introduces itself:            POST /oauth/register
   3. It sends the person to:          GET  /oauth/authorize
      which checks the request and passes the person on to the yes/no page
      on the WEBSITE (the "connect" screen).
   4. The person, signed in as usual, says yes or no:
                                       GET/POST /oauth/consent   (needs the person's login)
      A yes makes a one-time code, and the person is sent back to the assistant with it.
   5. The assistant swaps the code for tokens:  POST /oauth/token
      and later swaps its refresh token for new ones the same way.
   6. It can say "forget me":          POST /oauth/revoke
   The person can see and cut off their connections themselves:
       GET    /oauth/connections          (needs the person's login)
       DELETE /oauth/connections/:id
   The tokens only open the chat door (see middleware/mcpAuth.js).
   The standards followed: OAuth 2.1 with PKCE, RFC 8414 / 9728 (the business
   cards), RFC 7591 (introducing itself), RFC 8707 (tokens made for one
   address), RFC 9207 (the "iss" answer), RFC 7009 (forgetting).
   ===================================================================== */

import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { handleDbError } from '../middleware/errorHandler.js';
import {
  cleanExpired, createCode, deleteConnection, exchangeCode, findClient, listConnections, refreshTokens, registerClient, revokeByToken,
} from '../db/oauth.js';
import {
  ACCESS_LIFETIME, CHALLENGE_SHAPE, SCOPE, apiBase, cleanClientName, cleanRedirectUris, mcpResource, siteBase, withParams,
} from '../utils/oauth.js';

/* ---------- the "business cards" (no sign-in): mounted at /.well-known ---------- */

export const discoveryRouter = Router();

// Which chat door this is, and who signs people in for it (the same server)
function protectedResourceCard(req, res) {
  res.json({
    resource: mcpResource(),
    authorization_servers: [apiBase()],
    bearer_methods_supported: ['header'],
    scopes_supported: [SCOPE],
    resource_name: "WUBRG'r chat door",
  });
}
discoveryRouter.get('/oauth-protected-resource', protectedResourceCard);
discoveryRouter.get('/oauth-protected-resource/mcp', protectedResourceCard);

// Where each step of the sign-in lives, and what we support
discoveryRouter.get('/oauth-authorization-server', (req, res) => {
  res.json({
    issuer: apiBase(),
    authorization_endpoint: `${apiBase()}/oauth/authorize`,
    token_endpoint: `${apiBase()}/oauth/token`,
    registration_endpoint: `${apiBase()}/oauth/register`,
    revocation_endpoint: `${apiBase()}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
    authorization_response_iss_parameter_supported: true,
  });
});

/* ---------- the sign-in routes: mounted at /oauth ---------- */

export const oauthRouter = Router();

// Tokens and revoking arrive as a form (the OAuth way), not as JSON
const form = express.urlencoded({ extended: false, limit: '10kb' });

// The answer a chat app expects when something is wrong
const oauthError = (res, error, description, status = 400) => res.status(status).json({ error, error_description: description });

// Nothing here may be kept by a browser or a relay on the way
function noStore(res) {
  res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
}

// Checks the parts of an authorization request that the person's yes/no depends on. Gives back either
// { problem } (what is wrong, and whether it is safe to send the person back to the assistant with the
// error) or { client, request } with the cleaned-up request.
async function checkRequest(input) {
  const client = await findClient(input.client_id);
  // The return address must be one the assistant gave when it introduced itself. If not, the person is NEVER
  // sent there (an error shown here instead), so nobody can use us to bounce people to an address of their choice.
  if (!client || typeof input.redirect_uri !== 'string' || !client.redirectUris.includes(input.redirect_uri)) {
    return { problem: { description: 'Unknown app or return address', canRedirect: false } };
  }
  const state = typeof input.state === 'string' && input.state.length <= 500 ? input.state : undefined;
  const bad = (description) => ({ problem: { description, canRedirect: true, redirectUri: input.redirect_uri, state, code: 'invalid_request' } });
  if (input.response_type !== undefined && input.response_type !== 'code') {
    return { problem: { description: 'Only response_type=code is supported', canRedirect: true, redirectUri: input.redirect_uri, state, code: 'unsupported_response_type' } };
  }
  if (typeof input.code_challenge !== 'string' || !CHALLENGE_SHAPE.test(input.code_challenge)) return bad('A code_challenge is required');
  if (input.code_challenge_method !== undefined && input.code_challenge_method !== 'S256') return bad('Only code_challenge_method=S256 is supported');
  // The tokens are made for one address only. If the assistant names one, it must be ours.
  if (input.resource !== undefined && input.resource !== mcpResource()) return bad('Unknown resource');
  return {
    client,
    request: { clientId: client.id, redirectUri: input.redirect_uri, state, codeChallenge: input.code_challenge, resource: mcpResource() },
  };
}

// Where to send the person back to the assistant: with an error, or with the code
const backTo = (redirectUri, params) => withParams(redirectUri, { ...params, iss: apiBase() });

// Step 3: the assistant sends the person here. Valid requests are passed on to the website's yes/no page.
oauthRouter.get('/authorize', async (req, res) => {
  noStore(res);
  try {
    const checked = await checkRequest(req.query);
    if (checked.problem) {
      const { problem } = checked;
      if (!problem.canRedirect) return oauthError(res, 'invalid_request', problem.description);
      return res.redirect(302, backTo(problem.redirectUri, { error: problem.code, error_description: problem.description, state: problem.state }));
    }
    const { request } = checked;
    // The website page gets the same facts and checks them again when the person decides
    const page = withParams(`${siteBase()}connect`, {
      client_id: request.clientId, redirect_uri: request.redirectUri, state: request.state, code_challenge: request.codeChallenge, resource: request.resource,
    });
    return res.redirect(302, page);
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Step 2: a chat app introduces itself (no sign-in: any assistant may). It is limited per visitor in app.js.
oauthRouter.post('/register', async (req, res) => {
  noStore(res);
  const { client_name: name, redirect_uris: uris } = req.body ?? {};
  const redirectUris = cleanRedirectUris(uris);
  if (!redirectUris) return oauthError(res, 'invalid_redirect_uri', 'redirect_uris must be 1 to 5 https addresses (or localhost ones)');
  try {
    const client = await registerClient(cleanClientName(name), redirectUris);
    cleanExpired().catch(() => { /* tidying up can wait */ });
    return res.status(201).json({
      client_id: client.id,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Step 4a: the yes/no page asks "who is asking, and for what?" (the person is signed in to the website)
oauthRouter.get('/consent', requireAuth, async (req, res) => {
  noStore(res);
  try {
    const checked = await checkRequest(req.query);
    if (checked.problem) return oauthError(res, 'invalid_request', checked.problem.description);
    const { client, request } = checked;
    return res.json({ clientName: client.name, returnTo: new URL(request.redirectUri).host, scope: SCOPE });
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Step 4b: the person's answer. Each person may answer 20 times a minute at most.
oauthRouter.post('/consent', requireAuth, rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.user.sub,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a minute and try again.' },
}), async (req, res) => {
  noStore(res);
  const { approve, ...input } = req.body ?? {};
  if (typeof approve !== 'boolean') return oauthError(res, 'invalid_request', 'approve must be true or false');
  try {
    const checked = await checkRequest(input);
    if (checked.problem) return oauthError(res, 'invalid_request', checked.problem.description);
    const { request } = checked;
    if (!approve) return res.json({ redirect: backTo(request.redirectUri, { error: 'access_denied', state: request.state }) });
    const code = await createCode({
      user: req.user.sub, client: request.clientId, redirectUri: request.redirectUri, codeChallenge: request.codeChallenge, resource: request.resource,
    });
    return res.json({ redirect: backTo(request.redirectUri, { code, state: request.state }) });
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Step 5: swap a code (or a refresh token) for tokens
oauthRouter.post('/token', form, async (req, res) => {
  noStore(res);
  const body = req.body ?? {};
  try {
    let pair = null;
    if (body.grant_type === 'authorization_code') {
      if (body.resource !== undefined && body.resource !== mcpResource()) return oauthError(res, 'invalid_target', 'Unknown resource');
      pair = await exchangeCode({
        code: body.code, clientId: body.client_id, redirectUri: body.redirect_uri, verifier: body.code_verifier, resource: body.resource,
      });
    } else if (body.grant_type === 'refresh_token') {
      pair = await refreshTokens({ refreshToken: body.refresh_token, clientId: body.client_id });
    } else {
      return oauthError(res, 'unsupported_grant_type', 'Use authorization_code or refresh_token');
    }
    // One answer for every kind of failure, so nothing is revealed about which part was wrong
    if (!pair) return oauthError(res, 'invalid_grant', 'The code or token is not valid');
    return res.json({
      access_token: pair.accessToken,
      token_type: 'Bearer',
      expires_in: Math.floor(ACCESS_LIFETIME / 1000),
      refresh_token: pair.refreshToken,
      scope: SCOPE,
    });
  } catch (err) {
    return handleDbError(err, res);
  }
});

// Step 6: "forget me". Always answers 200, whether or not the token was known (as the standard asks).
oauthRouter.post('/revoke', form, async (req, res) => {
  noStore(res);
  try {
    await revokeByToken(req.body?.token);
    return res.json({});
  } catch (err) {
    return handleDbError(err, res);
  }
});

// The person's own list of connections, and cutting one off
oauthRouter.get('/connections', requireAuth, async (req, res) => {
  noStore(res);
  try {
    return res.json(await listConnections(req.user.sub));
  } catch (err) {
    return handleDbError(err, res);
  }
});

oauthRouter.delete('/connections/:id', requireAuth, async (req, res) => {
  noStore(res);
  try {
    return (await deleteConnection(req.user.sub, req.params.id)) ? res.status(204).end() : res.status(404).json({ error: 'Not found' });
  } catch (err) {
    return handleDbError(err, res);
  }
});
