/* =====================================================================
   THE "SEND FEEDBACK" WINDOW
   A pop-up with three boxes: a username (filled in for you when you are
   logged in), an email (optional: only so the owner can reply) and the
   feedback itself. "Send" posts it to the server (see lib/feedback.ts and
   server/routes/feedback.js), which emails it to the owner. Nobody sees where
   it goes: the owner's address is never in the app.
   - Send stays off until something is written.
   - While it is being sent the buttons wait; a problem is shown in red
     under the boxes and what was typed stays, so it can be tried again.
   - After it is sent the window says "Thank you!" with a Close button.
   - No box starts with the cursor in it, so the keyboard only opens when
     one is tapped.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import PopupWindow from '@/components/PopupWindow';
import TextField from '@/components/TextField';
import Button from '@/components/Button';
import { useColors } from '@/hooks/useTheme';
import { ApiError, apiRequest } from '@/lib/api';
import { APP_VERSION } from '@/lib/changes';
import { MAX_FEEDBACK, checkFeedback, feedbackBody } from '@/lib/feedback';
import { getServerUser, isServerSignedIn } from '@/lib/session';
import { SPACE } from '@/theme/colors';

export default function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const colors = useColors();
  // What has been typed. The username starts as the account's, when logged in.
  const [username, setUsername] = useState(() => getServerUser()?.username ?? '');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  // Is it being sent right now? Was it sent? Is there a problem to show?
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState('');

  // "Send": check it, then post it to the server
  async function send() {
    const wrong = checkFeedback({ email, message });
    if (wrong) { setProblem(wrong); return; }
    setProblem('');
    setSending(true);
    try {
      await apiRequest('/feedback', {
        method: 'POST',
        body: feedbackBody({ username, email, message }, { version: APP_VERSION ?? 'unknown', platform: Platform.OS }),
        // A logged-in person sends their login along, so the owner can tell which account it is
        auth: isServerSignedIn(),
        timeoutMs: 20000,
      });
      setSent(true);
    } catch (err) {
      // The server's own sentence when it gave one (too many, not set up...), otherwise a general one
      setProblem(err instanceof ApiError ? err.message : 'Couldn\'t send your feedback. Check your connection and try again.');
    }
    setSending(false);
  }

  // After sending: a thank-you, and nothing else to do but close it
  if (sent) {
    return (
      <PopupWindow title="Thank you!" onClose={onClose} buttons={[{ label: 'Close', onPress: onClose }]}>
        <Text style={[styles.text, { color: colors.text }]}>Your feedback was sent. It really helps.</Text>
      </PopupWindow>
    );
  }

  return (
    <PopupWindow
      title="Send feedback"
      onClose={onClose}
      buttons={[
        { label: 'Cancel', onPress: onClose, kind: 'secondary', disabled: sending },
        { label: sending ? 'Sending…' : (problem ? 'Try again' : 'Send'), onPress: send, disabled: sending || message.trim() === '' },
      ]}
    >
      <TextField label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
                 maxLength={60} placeholder="Optional" />
      <TextField label="Email (optional, so I can reply)" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
                 keyboardType="email-address" maxLength={254} placeholder="you@example.com" />
      <View style={styles.messageBox}>
        <TextField label="Your feedback" value={message} onChangeText={setMessage} multiline maxLength={MAX_FEEDBACK}
                   placeholder="What's working, what isn't, what you'd like to see..." style={styles.message} />
        <Text style={[styles.count, { color: colors.muted }]}>{message.length.toLocaleString('en-US')} / {MAX_FEEDBACK.toLocaleString('en-US')}</Text>
      </View>
      {problem !== '' && <Text style={[styles.problem, { color: colors.error }]} accessibilityLiveRegion="polite">{problem}</Text>}
    </PopupWindow>
  );
}

// The window's look: a roomy feedback box, a small counter under it, and the red problem line
const styles = StyleSheet.create({
  text: { fontSize: FONT.body, lineHeight: 22 },
  messageBox: { gap: 4 },
  message: { minHeight: 120, textAlignVertical: 'top' },
  count: { fontSize: FONT.caption, textAlign: 'right' },
  problem: { fontSize: FONT.small, lineHeight: 20, marginTop: SPACE.xs },
});
