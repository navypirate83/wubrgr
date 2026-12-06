/* =====================================================================
   TESTS: THE LOG IS CLEAN WHEN A DATABASE CALL FAILS, AND WHEN
   SOMETHING CRASHES THAT NOBODY CAUGHT
   (utils/log.js and utils/crashLog.js). All the names, emails and
   passwords below are made up.
   ===================================================================== */

import { jest } from '@jest/globals';
import { log, cleanText } from '../../utils/log.js';
import { installCrashLog } from '../../utils/crashLog.js';

afterEach(() => {
  jest.restoreAllMocks();
  process.env.LOG_LEVEL = 'silent';
});

test('the values a failed database call carries after "params:" never reach the log, but the query does', () => {
  const message = 'Failed query: insert into binders (name) values ($1)\nparams: Jane Q Public,Hunter2-made-up-pw';
  const cleaned = cleanText(message);
  expect(cleaned).toContain('insert into binders (name) values ($1)');
  expect(cleaned).toContain('params: [hidden]');
  expect(cleaned).not.toMatch(/Jane|Hunter2/);
});

test('an uncaught crash writes one cleaned "server_crashed" line (name and message only) and then stops the server', () => {
  process.env.LOG_LEVEL = 'error';
  const written = [];
  jest.spyOn(process.stderr, 'write').mockImplementation((text) => { written.push(String(text)); return true; });
  // Listen for the real events, but keep the listeners we add so they can be taken off again after the test
  const before = { e: process.listeners('uncaughtException'), r: process.listeners('unhandledRejection') };
  const exit = jest.fn();
  installCrashLog(exit);
  const addedRejection = process.listeners('unhandledRejection').find((fn) => !before.r.includes(fn));
  const addedException = process.listeners('uncaughtException').find((fn) => !before.e.includes(fn));

  const err = Object.assign(new Error('boom for jane@example.com'), { request: { password: 'p455w0rd' } });
  addedRejection(err);
  process.off('unhandledRejection', addedRejection);
  process.off('uncaughtException', addedException);

  expect(exit).toHaveBeenCalledWith(1);
  expect(written).toHaveLength(1);
  const line = JSON.parse(written[0]);
  expect(line).toMatchObject({ level: 'error', event: 'server_crashed' });
  expect(line.details.kind).toBe('unhandled_rejection');
  expect(line.details.err).toEqual({ name: 'Error', message: 'boom for [email hidden]' });
  expect(written[0]).not.toMatch(/p455w0rd|jane@/);
});

test('something thrown that is not an error (just text) is also written safely', () => {
  process.env.LOG_LEVEL = 'error';
  const written = [];
  jest.spyOn(process.stderr, 'write').mockImplementation((text) => { written.push(String(text)); return true; });
  log.error('server_crashed', { kind: 'x', err: { name: 'NotAnError', message: 'just text' } });
  expect(JSON.parse(written[0]).details.err.message).toBe('just text');
});
