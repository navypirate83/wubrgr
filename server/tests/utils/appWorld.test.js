/* =====================================================================
   TESTS: WHICH SHOP IS THE SERVER IN, AND IS IT SAFE?
   The check that runs when the server starts (utils/appWorld.js).
   The addresses below are made up: none of them is a real database.
   ===================================================================== */

import { appWorld, branchOf, worldProblem } from '../../utils/appWorld.js';

const LIVE = 'postgresql://someone:secret@ep-live-aaaa1111.us-east-2.aws.neon.tech/neondb?sslmode=require';
const LIVE_POOLED = 'postgresql://someone:secret@ep-live-aaaa1111-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
const DEV_POOLED = 'postgresql://someone:other@ep-dev-bbbb2222-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';

test('the world is "dev" only when APP_ENV says exactly dev; anything else is "prod"', () => {
  expect(appWorld({ APP_ENV: 'dev' })).toBe('dev');
  expect(appWorld({ APP_ENV: 'prod' })).toBe('prod');
  expect(appWorld({})).toBe('prod');
  expect(appWorld({ APP_ENV: 'DEV ' })).toBe('prod');
});

test('a branch is told by its host name, with or without -pooler, and never by the password', () => {
  expect(branchOf(LIVE)).toBe('ep-live-aaaa1111');
  expect(branchOf(LIVE_POOLED)).toBe('ep-live-aaaa1111');
  expect(branchOf('not an address')).toBe('');
  expect(branchOf(undefined)).toBe('');
});

test('dev against the live database is refused, whichever kind of address is used', () => {
  expect(worldProblem({ APP_ENV: 'dev', DATABASE_URL: LIVE_POOLED, LIVE_DATABASE_URL_UNPOOLED: LIVE })).toMatch(/live database/);
  expect(worldProblem({ APP_ENV: 'dev', DATABASE_URL: LIVE, LIVE_DATABASE_URL_UNPOOLED: LIVE })).toMatch(/live database/);
});

test('the refusal never contains an address or a password', () => {
  const message = worldProblem({ APP_ENV: 'dev', DATABASE_URL: LIVE_POOLED, LIVE_DATABASE_URL_UNPOOLED: LIVE });
  expect(message).not.toMatch(/postgresql|secret|ep-live/);
});

test('dev against a different database is fine', () => {
  expect(worldProblem({ APP_ENV: 'dev', DATABASE_URL: DEV_POOLED, LIVE_DATABASE_URL_UNPOOLED: LIVE })).toBeNull();
});

test('prod is never blocked by this check (the live address is not in Render at all)', () => {
  expect(worldProblem({ APP_ENV: 'prod', DATABASE_URL: LIVE_POOLED })).toBeNull();
  expect(worldProblem({ DATABASE_URL: LIVE_POOLED, LIVE_DATABASE_URL_UNPOOLED: LIVE })).toBeNull();
});
