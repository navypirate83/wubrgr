/* =====================================================================
   FILE STORAGE FROM THIS COMPUTER (for the scripts)
   The scripts that put files into, or fetch files from, Cloudflare R2
   (uploading the AI files, the nightly photo download, the one-time move)
   use these two small functions. They work in one of two ways, and pick by
   themselves:
   1. If the three R2 settings are in server/.env (R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY), they talk to R2 directly, the
      same way the server does (see utils/r2.js).
   2. Otherwise they use Cloudflare's own tool, "wrangler", which works with
      the sign-in done once with "npx wrangler login". No key is needed on
      this computer then.
   Nothing here ever prints a key or an address.
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { deleteFile, openFile, putFile, storageIsConfigured } from '../../utils/r2.js';

// Which way is in use (said once by the scripts that want to tell the person)
export const filesWay = () => (storageIsConfigured() ? 'direct (keys in .env)' : 'wrangler (the Cloudflare sign-in)');

// Run wrangler (a program Cloudflare makes). Throws with its last lines when it fails (never anything secret).
function wrangler(args) {
  const run = spawnSync('npx', ['--yes', 'wrangler@4', ...args], { encoding: 'utf8', shell: true, timeout: 5 * 60 * 1000 });
  if (run.status !== 0) {
    const said = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim().split('\n').slice(-6).join(' | ');
    throw new Error(`wrangler ${args.slice(0, 3).join(' ')} failed: ${said.slice(0, 400)}`);
  }
}

// Fetch one file from a bucket and write it to "toPath" (creating the folder if needed). Gives false when there is no such file.
export async function fetchFileTo(bucket, key, toPath) {
  fs.mkdirSync(path.dirname(toPath), { recursive: true });
  if (storageIsConfigured()) {
    const file = await openFile(bucket, key);
    if (!file) return false;
    await pipeline(Readable.fromWeb(file.body), fs.createWriteStream(toPath));
    return true;
  }
  try {
    // The folder path can hold spaces ("AI Class"), so it is wrapped in quotes for the shell
    wrangler(['r2', 'object', 'get', `${bucket}/${key}`, '--file', `"${toPath}"`, '--remote']);
    return true;
  } catch (err) {
    if (/not exist|not found|404|NoSuchKey/i.test(err.message)) return false;
    throw err;
  }
}

// Upload a file from this computer into a bucket (replacing one with the same name)
export async function sendFileFrom(bucket, key, fromPath, contentType) {
  if (storageIsConfigured()) {
    await putFile(bucket, key, fs.readFileSync(fromPath), contentType);
    return;
  }
  // The content type can hold spaces and a semicolon ("text/plain; charset=utf-8"), so it is wrapped in quotes for the shell
  wrangler(['r2', 'object', 'put', `${bucket}/${key}`, '--file', `"${fromPath}"`, '--content-type', `"${contentType}"`, '--remote']);
}

// Delete a file from a bucket (fine if it is not there)
export async function removeFile(bucket, key) {
  if (storageIsConfigured()) {
    await deleteFile(bucket, key);
    return;
  }
  try {
    wrangler(['r2', 'object', 'delete', `${bucket}/${key}`, '--remote']);
    // (the delete takes no file path, so nothing here needs quotes)
  } catch (err) {
    if (!/not exist|not found|404|NoSuchKey/i.test(err.message)) throw err;
  }
}
