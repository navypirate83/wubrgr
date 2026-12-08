/* =====================================================================
   THE APP'S OUTERMOST FRAME (the "root layout")
   Expo Router draws this around every screen. It:
   - keeps the splash screen (the app's icon on a dark background) up
     until everything saved on this device has been read into memory
     (see lib/storage.ts), so no screen ever starts out empty
   - watches the window's size, so the right page layout (the phone's or the
     wide screen's) is in use as it changes
   - writes down every page you visit, for the header's back arrow (see
     lib/navHistory.ts)
   - sets up the things every screen shares: gestures (swipes and long
     presses), TanStack Query (which fetches and remembers Scryfall's
     card data), and the light/dark colors for the navigation bars
   - lays out the screens as a "Stack": the tabs at the bottom, and
     screens that slide in on top of them (logging in)
   ===================================================================== */

import { useEffect, useState } from 'react';
import { BackHandler, Platform, useWindowDimensions } from 'react-native';
import { Stack, ThemeProvider, DarkTheme, DefaultTheme, useGlobalSearchParams, useNavigationContainerRef, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { loadStorage, storageHadProblems } from '@/lib/storage';
import { onAccountDeleted } from '@/lib/accountEvents';
import { clearDeviceData } from '@/lib/clearOnLogout';
import { showMessage } from '@/lib/dialogs';
import { loadSession } from '@/lib/session';
import { loadSavedPrices } from '@/lib/priceSaving';
import { followScreenSize } from '@/lib/settings';
import { canGoBackInApp, goBackInApp, hrefFor, recordVisit } from '@/lib/navHistory';
import { setNavigationHandle } from '@/lib/navigationHandle';
import { armBackSwipe, installBackSwipe } from '@/lib/webBack';
import { loadPictureCache } from '@/lib/pictureCache';
import { disablePageZoom } from '@/lib/noPageZoom';
import { useAutoSync } from '@/hooks/useAutoSync';
import { RequestError } from '@/lib/http';
import { useColors, useTheme } from '@/hooks/useTheme';
import AppHeader from '@/components/AppHeader';
import SyncChoiceHost from '@/components/SyncChoiceHost';
import MergeChoiceHost from '@/components/MergeChoiceHost';
import DialogHost from '@/components/DialogHost';
import CrashReportHost from '@/components/CrashReportHost';

// Keep the splash screen showing until we say it can go (below)
SplashScreen.preventAutoHideAsync().catch(() => { /* already hidden */ });

// TanStack Query runs the requests for Scryfall's card data, and keeps
// ("caches") the answers, so looking at the same card again is instant.
// These are its settings for every request:
//  - staleTime Infinity: card details don't change while the app is
//    open, so an answer it already has is never downloaded again.
//  - retry: when a request fails in a way that trying again might fix
//    (no reply, or Scryfall too busy), try again up to 2 more times.
//    A "card not found" answer isn't tried again: it would just fail again.
//  - refetchOnWindowFocus false: don't re-download when you come back
//    to the app.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      retry: (failureCount, error) => error instanceof RequestError && error.retryable && failureCount < 2,
      refetchOnWindowFocus: false,
    },
  },
});

// The tabs are always at the bottom of the stack, even when a screen
// like Log in is opened straight from its address (a link, or reloading
// the page), so its back arrow always leads back to the tabs
export const unstable_settings = { initialRouteName: '(tabs)' };

// The frame itself
export default function RootLayout() {
  // Has everything saved on this device been read yet?
  const [ready, setReady] = useState(false);

  // On the website, turn off the browser's own pinch-to-zoom for the whole
  // app (the Grid view has its own pinch zoom: see lib/noPageZoom.ts)
  useEffect(() => { disablePageZoom(); }, []);

  // Read it all once, when the app starts, then hide the splash screen.
  // Then pick up a saved login to the WUBRG'r server (it doesn't wait for
  // the internet: the app opens straight away)
  useEffect(() => {
    // Read which card pictures are saved on this phone. The app doesn't
    // wait for it: until it's done, pictures simply load from the internet.
    loadPictureCache().catch(() => { /* nothing saved yet, or unreadable */ });
    // The prices remembered from last time are read too, so binders are already
    // in order on the very first screen (see lib/priceMemory.ts)
    Promise.all([loadStorage().then(loadSession), loadSavedPrices()]).finally(() => {
      setReady(true);
      SplashScreen.hideAsync().catch(() => { /* already hidden */ });
    });
  }, []);

  // Keep the page layout matching the window: narrow windows (phones) use
  // the phone layout, wide ones the wide-screen layout (see settings.ts).
  // It waits until everything saved has been read, so the saved layouts
  // are the ones used (not the starting ones).
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (ready) followScreenSize(width);
  }, [ready, width]);

  // Write down each page as it's arrived at (its address, with the "?"
  // parts), so the back arrow can go back through them
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const href = hrefFor(pathname, params);
  // Give the trail a way to see which screen is showing, and to uncover an earlier one
  const navigation = useNavigationContainerRef();
  setNavigationHandle(navigation);
  useEffect(() => {
    recordVisit(href);
    // On the website, the browser's Back button (and a phone's back swipe) does what the back arrow does (see lib/webBack.ts)
    installBackSwipe();
    setTimeout(armBackSwipe, 0);
  }, [href]);

  // Android's own Back button (or back swipe) does what the header's arrow does. On the first page
  // there's nothing to go back to, so the phone's usual behaviour (leaving the app) is kept. A screen
  // or pop-up that handles Back itself is asked first. (Set up a moment late so it comes before the
  // navigation's own handling of Back.)
  useEffect(() => {
    if (!ready || Platform.OS !== 'android') return;
    let listener: { remove: () => void } | null = null;
    const timer = setTimeout(() => {
      listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canGoBackInApp()) return false;
        goBackInApp();
        return true;
      });
    }, 0);
    return () => { clearTimeout(timer); listener?.remove(); };
  }, [ready]);

  // Until then, draw nothing (the splash screen is still covering it)
  if (!ready) return null;

  return (
    // GestureHandlerRootView: swipes and long presses only work inside it,
    // so it wraps everything
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemedStack />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

// The screens, colored for the theme. (A separate piece, because it
// needs useColors, which only works once the saved theme has been read.)
function ThemedStack() {
  // While signed in to the server, keep it and this device the same
  useAutoSync();
  // If what's saved on this device couldn't be read when the app started,
  // say so (once per time the app is opened): nothing is saved for those
  // values during this run, so changes to them would be lost
  useEffect(() => {
    if (!storageHadProblems()) return;
    showMessage(
      'Some saved data couldn\'t be read',
      'The app couldn\'t read everything saved on this device. To keep your saved data safe, changes to the parts that couldn\'t be read won\'t be saved this time. Close the app completely and open it again. If this keeps happening, log in so your account can bring your data back.',
    );
  }, []);
  // The account this device was signed in to was DELETED (on another device, or by an admin): the
  // server tells us the next time this device asks it for anything. Everything it holds of that
  // account is cleared, and a pop-up says why, so a deleted account's cards don't sit on here forever.
  useEffect(() => onAccountDeleted(() => {
    void clearDeviceData()
      .catch(() => { /* if clearing fails, the message still tells the truth */ })
      .then(() => showMessage('This account was deleted', 'The account you were signed in to has been deleted, so its binders, lists and decks have been removed from this device too. You can make a new account, or use the app without one.'));
  }), []);
  const theme = useTheme();
  const colors = useColors();

  // The colors React Navigation uses for its own parts (the bars at the
  // top and bottom, and the background behind sliding screens), started
  // from its built-in light or dark set
  const base = theme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      {/* The phone's own status bar (clock, battery): light text on the
          dark theme, dark text on the light one */}
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // Every screen's bar at the top is the app's own, so they're all
          // the same slim size (see AppHeader.tsx)
          header: (props) => <AppHeader {...props} />,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        {/* The tabs (Home, The Shelf, Card Finder, Settings) draw their
            own headers, so this one is hidden */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'WUBRG\'r' }} />
        {/* Screens that slide in on top of the tabs */}
        <Stack.Screen name="login" options={{ title: 'Account' }} />
        {/* What a share QR code opens: someone else's binder, list or deck (it draws its own top bar) */}
        <Stack.Screen name="share/[token]" options={{ headerShown: false, title: 'Shared cards' }} />
        {/* (Help and the Admin page, People, are not here: they live with the tabs, so
            the bottom tabs or side menu stay up on them. See (tabs)/_layout.tsx.) */}
      </Stack>
      {/* The "Phone and Google Drive don't match" window: invisible until
          the sync code asks which way to sync (see lib/driveSync.ts) */}
      <SyncChoiceHost />
      {/* The "same name on both" window: invisible until the sync with
          the account finds a binder or list that is on this device and in
          the account with different cards (see lib/serverSync.ts) */}
      <MergeChoiceHost />
      {/* The app's own message and yes/no window: invisible until some code
          calls showMessage or askYesNo (see lib/dialogs.ts) */}
      <DialogHost />
      {/* After a crash, asks (once) whether to copy the details; draws nothing otherwise (Android only) */}
      <CrashReportHost />
    </ThemeProvider>
  );
}
