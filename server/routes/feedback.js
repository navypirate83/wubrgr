/* =====================================================================
   FEEDBACK (/feedback)
   - POST /feedback   send a piece of feedback, which is emailed to the owner
   Anybody may send it, signed in or not (a signed-in person is recognised and
   the owner is told which account it came from; see optionalAuth in
   middleware/auth.js). The owner's email address is a server setting
   (FEEDBACK_TO) and is never sent to the app, so nobody can read it.
   The message is emailed straight away and NOT kept in the database.
   Protection: an hourly limit per visitor (set in app.js), a length limit, only
   plain text goes in the email, and a hidden "website" box in the form that a
   real person never fills in (a robot filling in every box gives itself away:
   its message is quietly thrown away while it is told "thank you").
   ===================================================================== */

import { Router } from 'express';
import { mailIsConfigured, sendMail } from '../utils/mail.js';
import { log } from '../utils/log.js';

const router = Router();

// The longest piece of feedback, and a rough "looks like an email" check
const MAX_MESSAGE = 2000;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// One line of text with every hidden control character (including line breaks) removed, cut to "max" characters
const oneLine = (value, max) => (typeof value === 'string'
  ? value.replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  : '');

// Several lines of text: line breaks and tabs are kept, every other hidden control character is removed
const manyLines = (value) => (typeof value === 'string'
  ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '').trim()
  : '');

router.post('/', async (req, res) => {
  const body = req.body ?? {};

  // A robot filled in the hidden box: say thank you, send nothing
  if (typeof body.website === 'string' && body.website.trim() !== '') return res.json({ message: 'Thank you!' });

  const message = manyLines(body.message);
  if (message === '') return res.status(400).json({ error: 'Please write your feedback first.' });
  if (message.length > MAX_MESSAGE) return res.status(400).json({ error: `Please keep your feedback under ${MAX_MESSAGE.toLocaleString('en-US')} characters.` });

  const email = oneLine(body.email, 300);
  if (email !== '' && (email.length > 254 || !EMAIL_SHAPE.test(email))) {
    return res.status(400).json({ error: 'That email address doesn\'t look right. Leave it empty if you would rather not give one.' });
  }
  const typedName = oneLine(body.username, 60);

  // Which app sent it (only short, plain values are kept)
  const version = typeof body.app?.version === 'string' && /^[0-9A-Za-z.+-]{1,20}$/.test(body.app.version) ? body.app.version : 'unknown';
  const platform = ['web', 'android', 'ios'].includes(body.app?.platform) ? body.app.platform : 'unknown';

  // Email must be set up, and the owner's address must be known
  const to = (process.env.FEEDBACK_TO ?? '').trim();
  if (!mailIsConfigured() || to === '') return res.status(503).json({ error: 'Feedback isn\'t set up on this server yet.' });

  // Who the owner is told it is from: the account when signed in (worked out by the server, so it can't be faked), and what was typed
  const account = req.account ? `${req.account.username} (${req.account.email}), account id ${req.account.id}` : 'not signed in';
  const who = typedName || req.account?.username || 'a visitor';
  const text = [
    'New feedback from the WUBRG\'r app',
    '',
    `Username typed: ${typedName || '(none)'}`,
    `Email typed: ${email || '(none)'}`,
    `Signed in as: ${account}`,
    `App: ${version} on ${platform}`,
    `Sent: ${new Date().toISOString()}`,
    '',
    '--- feedback ---',
    message,
  ].join('\n');

  try {
    await sendMail({ to, subject: `WUBRG'r feedback from ${who}`, text, replyTo: email || undefined });
    return res.json({ message: 'Thank you! Your feedback was sent.' });
  } catch (err) {
    // Only the reason is logged, never what the person wrote
    log.warn('feedback_email_failed', { message: err.message });
    return res.status(502).json({ error: 'Couldn\'t send your feedback right now. Please try again in a little while.' });
  }
});

export default router;
