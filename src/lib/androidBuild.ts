/* =====================================================================
   THE ANDROID APP: WHERE TO GET IT, AND IS THERE A NEWER ONE?
   The installer file is kept on the project's GitHub page, always under
   the same name, so the link never changes. A small file on the website
   (public/android-latest.json) says when that installer was built, its size
   and its version number. The
   installed app knows when IT was built (the date below), so it can tell
   when the website has a newer one. Dates are compared, not version
   numbers, because two builds can carry the same version number.

   BEFORE every Android build: set ANDROID_BUILD_DATE to the time now.
   AFTER the build, once the new installer has been uploaded: put the same
   time in public/android-latest.json, with the version that was built. (Doing that last means nobody is told
   about a newer app before it can be downloaded.)
   Plain TypeScript with no React in it.
   ===================================================================== */

import { SITE_URL } from './site.ts';

// When this copy of the app was built (in UTC, the world's common clock)
export const ANDROID_BUILD_DATE = '2026-12-08T20:58:38Z';

// The newest installer, on the project's GitHub page
export const ANDROID_APK_URL = 'https://github.com/navypirate83/wubrgr/releases/download/android/WUBRGr.apk';

// What the website's small file says: when the installer was built, its size and its version
// (the version is the INSTALLER's, which can be behind the website's)
export type LatestBuild = { built: string; megabytes: number; version?: string };

// The file's contents if they make sense, otherwise null
export function readLatest(data: unknown): LatestBuild | null {
  const { built, megabytes, version } = (data ?? {}) as { built?: unknown; megabytes?: unknown; version?: unknown };
  if (typeof built !== 'string' || Number.isNaN(Date.parse(built))) return null;
  const size = typeof megabytes === 'number' && megabytes > 0 ? megabytes : 0;
  // Only a plain number like 2.15.0 is shown; anything else is left out
  const number = typeof version === 'string' && /^[0-9]+[.][0-9]+[.][0-9]+$/.test(version) ? version : undefined;
  return { built, megabytes: size, ...(number && { version: number }) };
}

// Was the website's installer built after this copy?
export function isNewer(latest: LatestBuild | null, mine: string = ANDROID_BUILD_DATE): boolean {
  return latest !== null && Date.parse(latest.built) > Date.parse(mine);
}

// Ask the website. "site" ends with a /. No internet, or an odd answer: null.
export async function fetchLatestBuild(site: string = SITE_URL): Promise<LatestBuild | null> {
  try {
    // The number on the end makes the address new each time, so an old saved answer isn't reused
    const response = await fetch(`${site}android-latest.json?at=${Date.now()}`);
    return response.ok ? readLatest(await response.json()) : null;
  } catch {
    return null;
  }
}
