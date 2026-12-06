/* =====================================================================
   TESTS: THE SERVER'S LOG
   One JSON line per event, the level setting, and above all: nothing
   secret gets into a line (utils/log.js). Every password, token, email
   and address below is made up.
   ===================================================================== */

import { jest } from '@jest/globals';
import { log } from '../../utils/log.js';

// Catch what the log writes, as a list of lines (parsed), instead of letting it reach the screen
function catchLog() {
  const lines = [];
  const grab = (stream) => jest.spyOn(stream, 'write').mockImplementation((text) => { lines.push({ stream, text: String(text) }); return true; });
  grab(process.stdout);
  grab(process.stderr);
  return {
    lines,
    parsed: () => lines.map((l) => ({ ...JSON.parse(l.text), isError: l.stream === process.stderr })),
    raw: () => lines.map((l) => l.text).join(''),
  };
}

afterEach(() => {
  jest.restoreAllMocks();
  process.env.LOG_LEVEL = 'silent';
});

test('a line is one line of JSON with a time, a level, an event and details', () => {
  process.env.LOG_LEVEL = 'info';
  const caught = catchLog();
  log.info('request_done', { route: 'POST /api/binders', status: 201, ms: 14 });
  expect(caught.lines).toHaveLength(1);
  expect(caught.lines[0].text.endsWith('\n')).toBe(true);
  expect(caught.lines[0].text.trim().split('\n')).toHaveLength(1);
  const [line] = caught.parsed();
  expect(line.level).toBe('info');
  expect(line.event).toBe('request_done');
  expect(line.details).toEqual({ route: 'POST /api/binders', status: 201, ms: 14 });
  expect(new Date(line.time).toISOString()).toBe(line.time);
});

test('warn and error go to the error stream; debug and info to the normal one', () => {
  process.env.LOG_LEVEL = 'debug';
  const caught = catchLog();
  log.debug('a'); log.info('b'); log.warn('c'); log.error('d');
  expect(caught.parsed().map((l) => [l.event, l.isError])).toEqual([['a', false], ['b', false], ['c', true], ['d', true]]);
});

test('LOG_LEVEL decides what comes out', () => {
  const caught = catchLog();
  process.env.LOG_LEVEL = 'warn';
  log.debug('a'); log.info('b'); log.warn('c'); log.error('d');
  expect(caught.parsed().map((l) => l.event)).toEqual(['c', 'd']);
  process.env.LOG_LEVEL = 'silent';
  log.error('e');
  expect(caught.parsed().map((l) => l.event)).toEqual(['c', 'd']);
});

test('a missing or odd LOG_LEVEL means info', () => {
  const caught = catchLog();
  delete process.env.LOG_LEVEL;
  log.debug('a'); log.info('b');
  process.env.LOG_LEVEL = 'LOUD';
  log.debug('c'); log.info('d');
  expect(caught.parsed().map((l) => l.event)).toEqual(['b', 'd']);
});

test('a detail named like a secret is never written, however deep it is', () => {
  process.env.LOG_LEVEL = 'info';
  const caught = catchLog();
  log.info('x', {
    password: 'hunter2hunter2', refreshToken: 'abc', Authorization: 'Bearer abc', cookie: 'a=b', email: 'me@example.com',
    apiKey: 'k', body: { password: 'p' }, address: 'somewhere', nested: { deep: { clientSecret: 'zzz' } }, userId: 'u1',
  });
  const text = caught.raw();
  for (const secret of ['hunter2', 'abc', 'a=b', 'me@example.com', 'somewhere', 'zzz']) expect(text).not.toContain(secret);
  expect(caught.parsed()[0].details.userId).toBe('u1');
});

test('secrets hidden inside text are blanked: an email, a database address, a login token and long codes', () => {
  process.env.LOG_LEVEL = 'info';
  const caught = catchLog();
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
  log.error('x', {
    message: `duplicate key for me@example.com at postgresql://user:pw123@ep-abc.neon.tech/db and ${jwt} and ${'a1B2'.repeat(15)}`,
  });
  const text = caught.raw();
  for (const secret of ['me@example.com', 'pw123', 'ep-abc.neon.tech', 'eyJhbGci', 'a1B2a1B2a1B2']) expect(text).not.toContain(secret);
  expect(caught.parsed()[0].details.message).toMatch(/\[email hidden\]/);
});

test('an error is written as its name and message only, never its stack or extra fields', () => {
  process.env.LOG_LEVEL = 'info';
  const caught = catchLog();
  const err = Object.assign(new Error('it broke for me@example.com'), { request: { password: 'p455w0rd' }, config: { token: 'tok' } });
  log.error('x', { err });
  const text = caught.raw();
  expect(text).not.toMatch(/p455w0rd|tok"|me@example|at Object|\.js:\d/);
  expect(caught.parsed()[0].details.err).toEqual({ name: 'Error', message: 'it broke for [email hidden]' });
});

test('long text and long lists are cut short, and the log never throws on odd values', () => {
  process.env.LOG_LEVEL = 'info';
  const caught = catchLog();
  const loop = {}; loop.self = loop;
  expect(() => log.info('x', { text: 'word '.repeat(500), list: Array.from({ length: 100 }, (_, i) => i), loop, fn: () => 1, big: 10n })).not.toThrow();
  const [line] = caught.parsed();
  expect(line.details.text.length).toBeLessThanOrEqual(300);
  expect(line.details.list).toHaveLength(20);
});
