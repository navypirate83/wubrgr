/* =====================================================================
   TESTS: THE FEEDBACK FORM (POST /feedback)
   The email service is faked: the test catches the request the server
   would send and reads what is in it. No real email is ever sent.
   ===================================================================== */

import request from 'supertest';
import { jest } from '@jest/globals';
import app from '../../app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../helpers/db.js';
import { makeUser, bearer } from '../helpers/users.js';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(async () => {
  await clearTestDb();
  process.env.RESEND_API_KEY = 'fake';
  process.env.MAIL_FROM = 'Test <test@example.com>';
  process.env.FEEDBACK_TO = 'owner@example.com';
});
afterEach(() => jest.restoreAllMocks());

// Pretend to be the mail service, and keep what was sent
function fakeMail({ ok = true } = {}) {
  const sent = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok, status: ok ? 200 : 500 };
  });
  return sent;
}

const send = (body, auth) => {
  const req = request(app).post('/feedback');
  if (auth) req.set('Authorization', auth);
  return req.send(body);
};

test('a visitor\'s feedback is emailed to the owner, with a reply address when they gave one', async () => {
  const sent = fakeMail();
  const res = await send({ username: 'alex_m', email: 'alex@example.com', message: 'Love the binders.\nThe scanner is slow.', app: { version: '2.7.6', platform: 'android' } });
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ message: 'Thank you! Your feedback was sent.' });
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toEqual(['owner@example.com']);
  expect(sent[0].reply_to).toBe('alex@example.com');
  expect(sent[0].subject).toBe('WUBRG\'r feedback from alex_m');
  expect(sent[0].text).toContain('Username typed: alex_m');
  expect(sent[0].text).toContain('Email typed: alex@example.com');
  expect(sent[0].text).toContain('Signed in as: not signed in');
  expect(sent[0].text).toContain('App: 2.7.6 on android');
  // Line breaks in the message are kept
  expect(sent[0].text).toContain('Love the binders.\nThe scanner is slow.');
  // The owner's address is never sent back to the app
  expect(JSON.stringify(res.body)).not.toContain('owner@example.com');
});

test('with no email typed there is no reply address, and the other boxes may be empty', async () => {
  const sent = fakeMail();
  const res = await send({ message: 'Just a thought.' });
  expect(res.status).toBe(200);
  expect(sent[0].reply_to).toBeUndefined();
  expect(sent[0].subject).toBe('WUBRG\'r feedback from a visitor');
  expect(sent[0].text).toContain('Email typed: (none)');
  expect(sent[0].text).toContain('App: unknown on unknown');
});

test('a signed-in person is recognised by the server, whatever they typed in the boxes', async () => {
  const sent = fakeMail();
  const user = await makeUser();
  const res = await send({ username: 'someone-else', message: 'Hello' }, bearer(user));
  expect(res.status).toBe(200);
  expect(sent[0].text).toContain(`Signed in as: ${user.username} (${user.email}), account id ${user.id}`);
  expect(sent[0].text).toContain('Username typed: someone-else');
});

test('a bad or old sign-in token does not stop feedback: the person is just a visitor', async () => {
  const sent = fakeMail();
  const res = await send({ message: 'Hello' }, 'Bearer not-a-real-token');
  expect(res.status).toBe(200);
  expect(sent[0].text).toContain('Signed in as: not signed in');
});

test('empty, blank, too long and badly formed input is turned away with a plain message, and nothing is sent', async () => {
  const sent = fakeMail();
  expect((await send({})).status).toBe(400);
  expect((await send({ message: '   \n  ' })).status).toBe(400);
  expect((await send({ message: 42 })).status).toBe(400);
  const long = await send({ message: 'x'.repeat(2001) });
  expect(long.status).toBe(400);
  expect(long.body.error).toMatch(/under 2,000 characters/);
  const badEmail = await send({ message: 'Hello', email: 'not an email' });
  expect(badEmail.status).toBe(400);
  expect(badEmail.body.error).toMatch(/email address/);
  expect(sent).toHaveLength(0);
  // Exactly 2,000 is fine
  expect((await send({ message: 'x'.repeat(2000) })).status).toBe(200);
});

test('line breaks typed into the name or email can\'t add headers or lines to the email', async () => {
  const sent = fakeMail();
  await send({ username: 'bob\r\nBcc: evil@example.com', email: 'bob@example.com', message: 'Hello' });
  expect(sent[0].subject).not.toMatch(/[\r\n]/);
  expect(sent[0].subject).toBe('WUBRG\'r feedback from bob Bcc: evil@example.com');
  expect(sent[0].text.split('\n').filter((line) => line.startsWith('Bcc:'))).toHaveLength(0);
});

test('a robot that fills in the hidden "website" box is thanked and nothing is sent', async () => {
  const sent = fakeMail();
  const res = await send({ message: 'Buy my things', website: 'http://spam.example.com' });
  expect(res.status).toBe(200);
  expect(sent).toHaveLength(0);
});

test('without email set up, or without the owner\'s address, it says so (503) and nothing is sent', async () => {
  const sent = fakeMail();
  process.env.FEEDBACK_TO = '';
  expect((await send({ message: 'Hello' })).status).toBe(503);
  process.env.FEEDBACK_TO = 'owner@example.com';
  process.env.RESEND_API_KEY = '';
  const res = await send({ message: 'Hello' });
  expect(res.status).toBe(503);
  expect(res.body.error).toMatch(/isn't set up/);
  expect(sent).toHaveLength(0);
});

test('when the mail service fails, the person is told to try again, and the log never holds what they wrote', async () => {
  fakeMail({ ok: false });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const res = await send({ message: 'My private opinion', email: 'me@example.com' });
  expect(res.status).toBe(502);
  expect(res.body.error).toMatch(/try again/);
  const logged = JSON.stringify(log.mock.calls);
  expect(logged).not.toContain('My private opinion');
  expect(logged).not.toContain('me@example.com');
});
