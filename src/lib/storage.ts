/* =====================================================================
   SAVED VALUES (AsyncStorage)
   Everything the app keeps on this device (the list of binders, each
   binder's cards, settings, the theme...) is saved with AsyncStorage:
   React Native's simple store of named text values. It works on phones
   (a small database inside the app) and on the web (the browser's
   localStorage).
   AsyncStorage answers "a moment later" (asynchronously), but most of
   the app wants answers straight away. So:
     - when the app starts, loadStorage() reads every saved value into
       memory (the app waits for it before drawing anything)
     - reading then comes straight from memory
     - saving changes memory straight away, and writes to AsyncStorage
       in the background
   Every name is saved with "wubrgrexpo:" in front. On the web, this app
   and the original WUBRG'r site live at the same address
   (navypirate83.github.io), so they share the browser's localStorage;
   the prefix keeps each app's values apart.
   Plain TypeScript with no React in it.
   ===================================================================== */

import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { markSession } from './scanner/crashTrail';

// What goes in front of every saved name
const PREFIX = 'wubrgrexpo:';

// Every saved value, by name (without the prefix): the copy in memory
const values = new Map<string, string>();

// Did the last background save fail (e.g. the device is out of space)?
// Then storageSet says so, so the page can warn.
let lastWriteFailed = false;

// Did reading the saved values at start-up fail (even after trying again)? Then the app runs with nothing loaded, and
// to be safe nothing is written to AsyncStorage this time, so the real saved values can't be overwritten by empty ones.
let loadFailed = false;
export function storageLoadFailed(): boolean {
  return loadFailed;
}

// Names (without the prefix) of saved values that exist on the device but could not be read at all, even by the rescue
// below. Such a value is NEVER overwritten by this run (see storageSet): a copy of it that looks empty must not replace the real one.
const unreadableKeys = new Set<string>();

// Did anything saved on this device fail to load this time (everything, or just some values)? The app shows a pop-up
// about it once each time it starts (see _layout.tsx), because nothing is saved for those values during this run.
export function storageHadProblems(): boolean {
  return loadFailed || unreadableKeys.size > 0;
}

// The Android add-on's way of reading a saved value in pieces (only in builds that have it)
type StoredValueAddOn = { readStoredValue?: (key: string) => Promise<string | null> };

// Try to read one saved value (its FULL name, with the prefix) through the add-on, which reads it in pieces so a value
// bigger than AsyncStorage's reading window still works. Android only. Never throws: gives null when it can't.
async function rescueValue(fullKey: string): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const addOn = requireOptionalNativeModule<StoredValueAddOn>('CardTextReader');
    if (!addOn || typeof addOn.readStoredValue !== 'function') return null;
    const text = await addOn.readStoredValue(fullKey);
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}

// The words of an error, for the crash diary (never any saved value, only what went wrong)
function whatWentWrong(err: unknown): string {
  return String((err as { message?: unknown })?.message ?? err).slice(0, 160);
}

// Read every saved value once. If reading them all in one go fails, it tries them one at a time, so one value that
// can't be read (too big, say) can't hide all the others. Throws only if even the list of names can't be read.
// Returns the names of the values that could not be read.
async function readAll(): Promise<string[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
  try {
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [key, value] of pairs) {
      if (value !== null) values.set(key.slice(PREFIX.length), value);
    }
    return [];
  } catch (err) {
    markSession(`saved values: reading them all at once failed (${whatWentWrong(err)}), reading one by one`);
    const unreadable: string[] = [];
    const rescued: string[] = [];
    for (const key of keys) {
      const name = key.slice(PREFIX.length);
      try {
        const value = await AsyncStorage.getItem(key);
        if (value !== null) values.set(name, value);
      } catch {
        // AsyncStorage can't read this one (too big, say): try reading it in pieces through the add-on
        const text = await rescueValue(key);
        if (text !== null) {
          values.set(name, text);
          rescued.push(name);
        } else {
          unreadable.push(name);
          unreadableKeys.add(name);
        }
      }
    }
    // Only the names are written in the diary, never the contents
    if (rescued.length > 0) markSession(`saved values: ${rescued.length} read in pieces (${rescued.slice(0, 6).join(', ')})`);
    return unreadable;
  }
}

// How long to wait before each new try (the phone can be busy for a few seconds right after an app update)
const RETRY_WAITS_MS = [400, 1000, 2500, 5000];

// Read every saved value into memory. Called once, when the app starts.
// If AsyncStorage can't be read it is tried again a few times, with longer waits. The reason for each failure goes in the
// crash diary. If it still can't be read the app starts with nothing loaded, but writing is switched off for this run (see
// loadFailed above), so the real saved values can't be overwritten by empty ones.
export async function loadStorage(): Promise<void> {
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    try {
      const unreadable = await readAll();
      // Some values could not be read: they are named in the diary (not their contents) and left alone
      if (unreadable.length > 0) markSession(`saved values: ${unreadable.length} could not be read (${unreadable.slice(0, 6).join(', ')})`);
      if (attempt > 0) markSession(`saved values read on try ${attempt + 1}`);
      return;
    } catch (err) {
      markSession(`saved values unreadable (${whatWentWrong(err)})${attempt < RETRY_WAITS_MS.length ? ', trying again' : ''}`);
      if (attempt < RETRY_WAITS_MS.length) await new Promise((resolve) => setTimeout(resolve, RETRY_WAITS_MS[attempt]));
    }
  }
  loadFailed = true;
  markSession('saved values unreadable: nothing loaded, saving switched off this run');
}

// Read a saved value, or null if there isn't one.
export function storageGet(key: string): string | null {
  return values.get(key) ?? null;
}

// Save a value: in memory straight away, then in AsyncStorage. Returns
// false if the last background save failed, so the page can warn.
export function storageSet(key: string, value: string): boolean {
  // A value that exists but could not be read is left alone (writing would replace the real one with this run's empty guess)
  if (unreadableKeys.has(key)) return false;
  values.set(key, value);
  if (loadFailed) return false;
  AsyncStorage.setItem(PREFIX + key, value).then(
    () => { lastWriteFailed = false; },
    () => { lastWriteFailed = true; },
  );
  return !lastWriteFailed;
}

// Save a value and WAIT until AsyncStorage has really written it (for the few values that must survive an app
// crash a moment later, like who is signed in). Gives false if it could not be written.
export async function storageSetNow(key: string, value: string): Promise<boolean> {
  if (unreadableKeys.has(key)) return false;
  values.set(key, value);
  if (loadFailed) return false;
  try {
    await AsyncStorage.setItem(PREFIX + key, value);
    lastWriteFailed = false;
    return true;
  } catch {
    lastWriteFailed = true;
    return false;
  }
}

// Forget a saved value.
export function storageRemove(key: string): void {
  // (removing is allowed even for an unreadable value: it only happens when the user deletes something on purpose)
  unreadableKeys.delete(key);
  values.delete(key);
  if (loadFailed) return;
  AsyncStorage.removeItem(PREFIX + key).catch(() => { /* already gone */ });
}

// Every saved name that starts with some text (like every binder's
// cards, "binderCards:..."), without the prefix.
export function storageKeys(startingWith: string): string[] {
  return [...values.keys()].filter((key) => key.startsWith(startingWith));
}
