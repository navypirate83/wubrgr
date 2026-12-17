/* =====================================================================
   TESTS: CHAT ASSISTANT SIGN-IN (OAuth)
   The promises: an assistant can only get in if the PERSON says yes; a code
   works once, only for the assistant and return address it was made for, and
   only with the right PKCE secret; tokens only open the chat door (and the
   app's own login token is refused there); a reused refresh token cuts the
   connection off; nobody can see or cut off someone else's connections; and
   disconnecting takes effect at once.
   ===================================================================== */

import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import app from '../../app.js';
import { requireMcpToken } from '../../middleware/mcpAuth.js';
import { oauthGrants, oauthTokens } from '../../db/schema.js';
import { countRows } from '../helpers/rows.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(disconnectTestDb);

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'a'.repeat(43) + 'B'.repeat(20);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

// A tiny stand-in for the chat door: it only checks the token and says who it is
const door = express();
door.get('/mcp', requireMcpToken, (req, res) => res.json({ user: req.user.id }));

// An assistant introduces itself
async function register(name = 'Claude') {
  const res = await request(app).post('/oauth/register').send({ client_name: name, redirect_uris: [REDIRECT] });
  return res.body.client_id;
}

// What the website's yes/no page sends along
function asked(clientId, extra = {}) {
  return { client_id: clientId, redirect_uri: REDIRECT, state: 'xyz', code_challenge: CHALLENGE, resource: 'https://api.navypirate83.com/mcp', ...extra };
}

// The person answers; returns the code from the address they are sent back to
async function allow(user, clientId, extra = {}) {
  const res = await request(app).post('/oauth/consent').set('Authorization', bearer(user)).send({ ...asked(clientId), approve: true, ...extra });
  expect([res.status, res.body.error_description ?? res.body.error]).toEqual([200, undefined]);
  const back = new URL(res.body.redirect);
  return { back, code: back.searchParams.get('code') };
}

// Swap a code for tokens
function swap(clientId, code, extra = {}) {
  return request(app).post('/oauth/token').type('form').send({
    grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: VERIFIER, ...extra,
  });
}

// The whole thing, start to finish
async function connect(user) {
  const clientId = await register();
  const { code } = await allow(user, clientId);
  const tokens = (await swap(clientId, code)).body;
  return { clientId, tokens };
}

test('the business cards say where everything is', async () => {
  const resource = await request(app).get('/.well-known/oauth-protected-resource/mcp');
  expect(resource.body).toMatchObject({ resource: 'https://api.navypirate83.com/mcp', authorization_servers: ['https://api.navypirate83.com'] });
  const server = await request(app).get('/.well-known/oauth-authorization-server');
  expect(server.body).toMatchObject({
    issuer: 'https://api.navypirate83.com',
    authorization_endpoint: 'https://api.navypirate83.com/oauth/authorize',
    token_endpoint: 'https://api.navypirate83.com/oauth/token',
    registration_endpoint: 'https://api.navypirate83.com/oauth/register',
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
  });
});

test('an assistant introduces itself, but only with safe return addresses', async () => {
  const ok = await request(app).post('/oauth/register').send({ client_name: '  Claude  ', redirect_uris: [REDIRECT] });
  expect(ok.status).toBe(201);
  expect(ok.body).toMatchObject({ client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' });
  expect(ok.body.client_id).toMatch(/^wc_/);
  for (const bad of [['http://evil.example/cb'], ['https://user:pw@claude.ai/cb'], ['https://claude.ai/cb#x'], [], 'https://claude.ai/cb', ['javascript:alert(1)']]) {
    expect((await request(app).post('/oauth/register').send({ client_name: 'X', redirect_uris: bad })).status).toBe(400);
  }
  // A program on the person's own computer may use localhost
  expect((await request(app).post('/oauth/register').send({ client_name: 'Dev tool', redirect_uris: ['http://localhost:8080/callback'] })).status).toBe(201);
});

test('authorize passes a good request on to the website page, and never sends anyone to an unknown address', async () => {
  const clientId = await register();
  const good = await request(app).get('/oauth/authorize').query({ response_type: 'code', ...asked(clientId), code_challenge_method: 'S256' });
  expect(good.status).toBe(302);
  const page = new URL(good.headers.location);
  expect(page.origin + page.pathname).toBe('https://wubrgr.navypirate83.com/connect');
  expect(page.searchParams.get('client_id')).toBe(clientId);
  expect(page.searchParams.get('state')).toBe('xyz');
  // An address the assistant never gave: shown as an error, NOT redirected
  const other = await request(app).get('/oauth/authorize').query({ response_type: 'code', ...asked(clientId, { redirect_uri: 'https://evil.example/cb' }) });
  expect(other.status).toBe(400);
  expect(other.headers.location).toBeUndefined();
  // A request that is wrong in another way goes back to the assistant with an error
  const noChallenge = await request(app).get('/oauth/authorize').query({ response_type: 'code', ...asked(clientId, { code_challenge: undefined }) });
  expect(noChallenge.status).toBe(302);
  expect(new URL(noChallenge.headers.location).searchParams.get('error')).toBe('invalid_request');
  const weakMethod = await request(app).get('/oauth/authorize').query({ response_type: 'code', ...asked(clientId), code_challenge_method: 'plain' });
  expect(new URL(weakMethod.headers.location).searchParams.get('error')).toBe('invalid_request');
  const wrongResource = await request(app).get('/oauth/authorize').query({ response_type: 'code', ...asked(clientId, { resource: 'https://other.example/mcp' }) });
  expect(new URL(wrongResource.headers.location).searchParams.get('error')).toBe('invalid_request');
});

test('the yes/no page needs the person signed in, and shows who is asking', async () => {
  const clientId = await register('Claude');
  expect((await request(app).get('/oauth/consent').query(asked(clientId))).status).toBe(401);
  expect((await request(app).post('/oauth/consent').send({ ...asked(clientId), approve: true })).status).toBe(401);
  const me = await makeUser();
  const info = await request(app).get('/oauth/consent').query(asked(clientId)).set('Authorization', bearer(me));
  expect(info.body).toEqual({ clientName: 'Claude', returnTo: 'claude.ai', scope: 'mcp:read' });
});

test('saying no sends the assistant back with access_denied and makes nothing', async () => {
  const me = await makeUser();
  const clientId = await register();
  const res = await request(app).post('/oauth/consent').set('Authorization', bearer(me)).send({ ...asked(clientId), approve: false });
  const back = new URL(res.body.redirect);
  expect(back.searchParams.get('error')).toBe('access_denied');
  expect(back.searchParams.get('state')).toBe('xyz');
  expect(back.searchParams.get('code')).toBeNull();
});

test('the full sign-in: yes, code, tokens, and the token opens the door for that person only', async () => {
  const me = await makeUser();
  const clientId = await register();
  const { back, code } = await allow(me, clientId);
  expect(code).toMatch(/^wcode_/);
  expect(back.searchParams.get('state')).toBe('xyz');
  expect(back.searchParams.get('iss')).toBe('https://api.navypirate83.com');
  const tokens = await swap(clientId, code);
  expect(tokens.status).toBe(200);
  expect(tokens.headers['cache-control']).toBe('no-store');
  expect(tokens.body).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'mcp:read' });
  const opened = await request(door).get('/mcp').set('Authorization', `Bearer ${tokens.body.access_token}`);
  expect(opened.body).toEqual({ user: String(me._id) });
});

test('a code works once, and a used one is refused', async () => {
  const me = await makeUser();
  const clientId = await register();
  const { code } = await allow(me, clientId);
  expect((await swap(clientId, code)).status).toBe(200);
  const again = await swap(clientId, code);
  expect(again.status).toBe(400);
  expect(again.body.error).toBe('invalid_grant');
});

test('a code needs the right PKCE secret, assistant, return address and resource (a wrong try burns it)', async () => {
  const me = await makeUser();
  const clientId = await register();
  const other = await register('Other');
  for (const wrong of [{ code_verifier: 'z'.repeat(50) }, { client_id: other }, { redirect_uri: 'https://claude.ai/other' }]) {
    const { code } = await allow(me, clientId);
    expect((await swap(clientId, code, wrong)).status).toBe(400);
    // Even the right answer now fails: the code was used up by the wrong try
    expect((await swap(clientId, code)).status).toBe(400);
  }
  // A token for some other address is turned away before the code is used, so the right try still works
  const { code } = await allow(me, clientId);
  expect((await swap(clientId, code, { resource: 'https://other.example/mcp' })).body.error).toBe('invalid_target');
  expect((await swap(clientId, code)).status).toBe(200);
  expect((await request(app).post('/oauth/token').type('form').send({ grant_type: 'password', username: 'a', password: 'b' })).body.error).toBe('unsupported_grant_type');
});

test('the app\'s own login token and made-up tokens do not open the chat door', async () => {
  const me = await makeUser();
  const { tokens } = { tokens: (await connect(me)).tokens };
  const noToken = await request(door).get('/mcp');
  expect(noToken.status).toBe(401);
  expect(noToken.headers['www-authenticate']).toContain('resource_metadata="https://api.navypirate83.com/.well-known/oauth-protected-resource/mcp"');
  expect((await request(door).get('/mcp').set('Authorization', bearer(me))).status).toBe(401);
  expect((await request(door).get('/mcp').set('Authorization', 'Bearer wat_made_up')).status).toBe(401);
  // A refresh token is not an access token
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${tokens.refresh_token}`)).status).toBe(401);
  // And the chat token does not open the app's own routes
  expect((await request(app).get('/binders').set('Authorization', `Bearer ${tokens.access_token}`)).status).toBe(401);
});

test('refreshing gives a new pair, the old access token stops, and reusing an old refresh token cuts the connection off', async () => {
  const me = await makeUser();
  const { clientId, tokens } = await connect(me);
  const refresh = (token) => request(app).post('/oauth/token').type('form').send({ grant_type: 'refresh_token', refresh_token: token, client_id: clientId });
  const next = await refresh(tokens.refresh_token);
  expect(next.status).toBe(200);
  expect(next.body.access_token).not.toBe(tokens.access_token);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${tokens.access_token}`)).status).toBe(401);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${next.body.access_token}`)).status).toBe(200);
  // The old refresh token again: a sign it was copied, so everything of this connection goes
  expect((await refresh(tokens.refresh_token)).status).toBe(400);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${next.body.access_token}`)).status).toBe(401);
  expect(await countRows(oauthGrants)).toBe(0);
  // A refresh token needs the assistant it was made for
  const fresh = await connect(me);
  const wrong = await request(app).post('/oauth/token').type('form').send({ grant_type: 'refresh_token', refresh_token: fresh.tokens.refresh_token, client_id: 'wc_other' });
  expect(wrong.status).toBe(400);
});

test('an expired access token is refused', async () => {
  const me = await makeUser();
  const { tokens } = await connect(me);
  const { db } = await import('../../db/client.js');
  const { eq } = await import('drizzle-orm');
  await db().update(oauthTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(oauthTokens.kind, 'access'));
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${tokens.access_token}`)).status).toBe(401);
});

test('connections are listed and cut off by their owner only, and cutting off works at once', async () => {
  const me = await makeUser();
  const you = await makeUser();
  const mine = await connect(me);
  await connect(you);
  const list = await request(app).get('/oauth/connections').set('Authorization', bearer(me));
  expect(list.body).toHaveLength(1);
  expect(list.body[0]).toMatchObject({ name: 'Claude' });
  // Someone else's connection looks like one that doesn't exist
  const yours = (await request(app).get('/oauth/connections').set('Authorization', bearer(you))).body[0].id;
  expect((await request(app).delete(`/oauth/connections/${yours}`).set('Authorization', bearer(me))).status).toBe(404);
  expect((await request(app).get('/oauth/connections')).status).toBe(401);
  // Disconnecting: the token stops working right away
  expect((await request(app).delete(`/oauth/connections/${list.body[0].id}`).set('Authorization', bearer(me))).status).toBe(204);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${mine.tokens.access_token}`)).status).toBe(401);
  expect((await request(app).get('/oauth/connections').set('Authorization', bearer(you))).body).toHaveLength(1);
});

test('"forget me" from the assistant cuts the connection off, whatever token it shows', async () => {
  const me = await makeUser();
  const { tokens } = await connect(me);
  expect((await request(app).post('/oauth/revoke').type('form').send({ token: tokens.access_token })).status).toBe(200);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${tokens.access_token}`)).status).toBe(401);
  // An unknown token is fine too
  expect((await request(app).post('/oauth/revoke').type('form').send({ token: 'nothing' })).status).toBe(200);
});

test('connecting again replaces the older connection of the same assistant, and deleting the account removes the rest', async () => {
  const me = await makeUser();
  const clientId = await register();
  const first = await swap(clientId, (await allow(me, clientId)).code);
  const second = await swap(clientId, (await allow(me, clientId)).code);
  expect(await countRows(oauthGrants)).toBe(1);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${first.body.access_token}`)).status).toBe(401);
  expect((await request(door).get('/mcp').set('Authorization', `Bearer ${second.body.access_token}`)).status).toBe(200);
  const gone = await request(app).delete('/auth/account').set('Authorization', bearer(me)).send({ password: 'test-pass-123' });
  expect([200, 204]).toContain(gone.status);
  expect(await countRows(oauthGrants)).toBe(0);
});
