/* =====================================================================
   FEEDBACK: THE CHECKS AND THE MESSAGE SENT
   The "Send feedback" form (components/FeedbackDialog.tsx) collects a
   username, an email (both optional) and the feedback itself. The server
   (server/routes/feedback.js) emails it to the owner. This file holds the
   plain, testable parts:
   - checkFeedback: is what was typed good enough to send? It gives the
     sentence to show when it isn't (the server checks again: this just
     saves a trip).
   - feedbackBody: the exact message sent to the server, with the app's
     version and where it runs (phone or website) added.
   Plain TypeScript with no React in it.
   Run its checks with:  node --test src/lib/feedback.test.ts
   ===================================================================== */

// The most characters the feedback itself may have (the server refuses more)
export const MAX_FEEDBACK = 2000;

// A rough "looks like an email" check: something, an @, something, a dot, something
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// What the form holds
export type FeedbackInput = { username: string; email: string; message: string };

// Gives a sentence saying what to fix, or null when it can be sent
export function checkFeedback({ email, message }: Pick<FeedbackInput, 'email' | 'message'>): string | null {
  if (message.trim() === '') return 'Please write your feedback first.';
  if (message.length > MAX_FEEDBACK) return `Please keep your feedback under ${MAX_FEEDBACK.toLocaleString('en-US')} characters.`;
  const mail = email.trim();
  if (mail !== '' && (mail.length > 254 || !EMAIL_SHAPE.test(mail))) {
    return 'That email address doesn\'t look right. Leave it empty if you would rather not give one.';
  }
  return null;
}

// The message sent to the server (spaces at the ends are tidied up here)
export function feedbackBody(input: FeedbackInput, app: { version: string; platform: string }) {
  return {
    username: input.username.trim(),
    email: input.email.trim(),
    message: input.message.trim(),
    app: { version: app.version, platform: app.platform },
  };
}
