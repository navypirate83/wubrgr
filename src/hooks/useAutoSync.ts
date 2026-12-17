/* =====================================================================
   KEEPING THE SERVER UP TO DATE BY ITSELF
   While you're signed in to the WUBRG'r server, this checks every 30
   seconds whether anything on the device changed (a card moved, a binder
   renamed...) and sends it. It also asks the server for news from your
   other devices every couple of minutes. It only does this while the app
   is being used (on screen, and on the website touched in the last 5
   minutes), so the database can sleep. Checking for a change needs no
   internet; only an actual sync does, and having none is fine: it tries
   again at the next check. Used once, in the root layout.
   ===================================================================== */

import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { isInUse } from '@/lib/inUse';
import { changedSinceSync, syncQuietly } from '@/lib/serverSync';
import { syncSettings } from '@/lib/settings';
import { useAccount } from '@/hooks/useAccount';
import { showMessage } from '@/lib/dialogs';

// How often to look for local changes, and how often to ask the server
// for news (milliseconds). Looking every 30 seconds (it used to be every 5)
// keeps the data used low, even when something is stuck and the app keeps
// trying again.
const CHECK_EVERY_MS = 30000;
const PULL_EVERY_MS = 120000;

// Has the "your changes couldn't be saved" pop-up been shown since the app
// was opened? It is shown once only, so a problem that lasts (like a full
// account) doesn't nag every 30 seconds.
let shownSyncProblem = false;

// Sync, and if the server refused or something other than "no internet" went
// wrong, tell the person once (see above)
async function syncAndWarn() {
  const problem = await syncQuietly();
  if (problem && !shownSyncProblem) {
    shownSyncProblem = true;
    showMessage('Couldn\'t save to your account', `${problem}\n\nYour changes are safe on this device. The app keeps trying in the background.`);
  }
}

export function useAutoSync() {
  const { serverSignedIn } = useAccount();

  useEffect(() => {
    if (!serverSignedIn) return;
    // Sync once straight away (sign-in, or the app opening). The settings
    // come along too (a failure is fine: it tries again at the next pull).
    syncAndWarn();
    syncSettings().catch(() => { /* offline: try again later */ });
    let lastPull = Date.now();
    // When the website was last clicked, typed in or scrolled
    let lastTouched = Date.now();
    // Can the app be seen? (website: the tab isn't hidden; phone: the app is in front)
    const visible = () => (Platform.OS === 'web' ? document.visibilityState === 'visible' : AppState.currentState === 'active');
    // The phone turns its screen off by itself, so only the website needs the "left alone" timer
    const inUse = () => (Platform.OS === 'web' ? isInUse(visible(), lastTouched, Date.now()) : visible());

    // One look: send changes, and ask for news if it has been long enough. Nothing happens while not in use.
    const look = () => {
      if (!inUse()) return;
      const due = Date.now() - lastPull >= PULL_EVERY_MS;
      if (due || changedSinceSync()) {
        lastPull = Date.now();
        syncAndWarn();
        if (due) syncSettings().catch(() => { /* offline: try again later */ });
      }
    };
    const timer = setInterval(look, CHECK_EVERY_MS);

    // Leaving: send anything still waiting now, because the timer won't while hidden.
    // Coming back: look straight away instead of waiting for the timer.
    const seenOrHidden = () => {
      if (visible()) { lastTouched = Date.now(); look(); }
      else if (changedSinceSync()) syncAndWarn();
    };
    // Someone touched the website: if it had been left alone, catch up now
    const touched = () => {
      const wasAway = !inUse();
      lastTouched = Date.now();
      if (wasAway) look();
    };
    const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

    // Start listening (the website and the phone report these in different ways)
    let watch: { remove: () => void } | undefined;
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', seenOrHidden);
      TOUCHES.forEach((name) => window.addEventListener(name, touched, { capture: true, passive: true }));
    } else {
      watch = AppState.addEventListener('change', seenOrHidden);
    }

    // Stop the timer and the listening when logged out
    return () => {
      clearInterval(timer);
      watch?.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', seenOrHidden);
        TOUCHES.forEach((name) => window.removeEventListener(name, touched, { capture: true }));
      }
    };
  }, [serverSignedIn]);
}
