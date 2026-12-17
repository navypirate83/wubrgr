/* =====================================================================
   TESTS: THE CHAT SIGN-IN'S SMALL TOOLS (utils/oauth.js)
   No database here: the PKCE check, the return-address rules, names and
   the web addresses.
   ===================================================================== */

import { createHash } from 'node:crypto';
import {
  apiBase, cleanClientName, cleanRedirectUris, isGoodRedirect, mcpResource, newSecret, pkceMatches, sha256Hex, siteBase, withParams,
} from '../../utils/oauth.js';

test('the PKCE proof matches only the secret it was made from', () => {
  const verifier = 'v'.repeat(50);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  expect(pkceMatches(verifier, challenge)).toBe(true);
  expect(pkceMatches('w'.repeat(50), challenge)).toBe(false);
  expect(pkceMatches(verifier, 'short')).toBe(false);
  // A secret that is too short or has odd characters is never accepted
  expect(pkceMatches('abc', createHash('sha256').update('abc').digest('base64url'))).toBe(false);
  expect(pkceMatches(undefined, challenge)).toBe(false);
});

test('only secure return addresses (or ones on the same computer) are allowed', () => {
  expect(isGoodRedirect('https://claude.ai/api/mcp/auth_callback')).toBe(true);
  expect(isGoodRedirect('http://localhost:3000/cb')).toBe(true);
  expect(isGoodRedirect('http://127.0.0.1/cb')).toBe(true);
  expect(isGoodRedirect('http://example.com/cb')).toBe(false);
  expect(isGoodRedirect('https://me:pw@example.com/cb')).toBe(false);
  expect(isGoodRedirect('https://example.com/cb#frag')).toBe(false);
  expect(isGoodRedirect('ftp://example.com')).toBe(false);
  expect(isGoodRedirect('not a url')).toBe(false);
  expect(isGoodRedirect(5)).toBe(false);
  expect(cleanRedirectUris(['https://a.example/x', 'https://a.example/x'])).toEqual(['https://a.example/x']);
  expect(cleanRedirectUris([])).toBeNull();
  expect(cleanRedirectUris(Array.from({ length: 6 }, (_, i) => `https://a.example/${i}`))).toBeNull();
});

test('a chat app\'s name is plain, short text', () => {
  expect(cleanClientName('  Claude \n Desktop ')).toBe('Claude Desktop');
  expect(cleanClientName('<script>alert(1)</script>')).toBe('script alert(1) /script');
  expect(cleanClientName('')).toBe('A chat assistant');
  expect(cleanClientName(undefined)).toBe('A chat assistant');
  expect(cleanClientName('x'.repeat(200))).toHaveLength(80);
});

test('addresses, fingerprints and secrets', () => {
  expect(apiBase()).toBe('https://api.navypirate83.com');
  expect(mcpResource()).toBe('https://api.navypirate83.com/mcp');
  expect(siteBase()).toBe('https://wubrgr.navypirate83.com/');
  expect(sha256Hex('a')).toHaveLength(64);
  expect(newSecret('wat')).toMatch(/^wat_[A-Za-z0-9_-]{43}$/);
  expect(newSecret('wat')).not.toBe(newSecret('wat'));
  // Parameters are added to a return address that already has some
  expect(withParams('https://a.example/cb?x=1', { code: 'c', state: undefined })).toBe('https://a.example/cb?x=1&code=c');
});
