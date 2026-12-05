/* =====================================================================
   UPLOAD THE AI SCANNER FILES TO FILE STORAGE (CLOUDFLARE R2)
   Reads the four AI files and ai.json that scripts/catalogue/build-ai-files.mjs
   made (in scripts/catalogue/out-ai/) and puts them in the AI bucket of
   Cloudflare R2, where the server hands them out (routes/aiFiles.js). A file
   with the same name is replaced. The sizes and checksums in ai.json are
   checked first. It only ever prints file names and sizes, never a key.
   It uses the R2 keys in server/.env when they are there, and otherwise the
   Cloudflare sign-in (see scripts/lib/localFiles.mjs).
   To run it (from the server folder), the "--yes" is required so it can
   never run by accident:
     node scripts/upload-ai-files.mjs --yes
   Optional: "--from <folder>" reads the files elsewhere.
   ===================================================================== */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AI_ALLOWED, AI_CONTENT_TYPES, AI_FILE_NAMES, AI_MANIFEST_NAME } from '../utils/aiFileNames.js';
import { aiBucket } from '../utils/r2.js';
import { filesWay, sendFileFrom } from './lib/localFiles.mjs';

// Read the choices typed after the command
const args = process.argv.slice(2);
const fromAt = args.indexOf('--from');
const here = path.dirname(fileURLToPath(import.meta.url));
const folder = path.resolve(fromAt >= 0 && args[fromAt + 1] ? args[fromAt + 1] : path.join(here, '..', '..', 'scripts', 'catalogue', 'out-ai'));

// A short message and a stop (the message never contains a secret)
function stop(message) {
  console.error(message);
  process.exit(1);
}

// Refuse to do anything unless "--yes" was typed
if (!args.includes('--yes')) stop('Nothing done. This writes into file storage; run it again with --yes to go ahead.');

// Check every file is there, and that the sizes and checksums in ai.json are true, BEFORE touching file storage
const files = {};
for (const name of AI_ALLOWED) {
  const file = path.join(folder, name);
  if (!fs.existsSync(file)) stop(`Missing file: ${name} (looked in ${folder})`);
  files[name] = file;
}
const manifest = JSON.parse(fs.readFileSync(files[AI_MANIFEST_NAME], 'utf8'));
for (const name of AI_FILE_NAMES) {
  const listed = manifest.files?.[name];
  const bytes = fs.readFileSync(files[name]);
  if (!listed || listed.bytes !== bytes.length) stop(`${name}: its size does not match ai.json`);
  if (listed.sha256 && crypto.createHash('sha256').update(bytes).digest('hex') !== listed.sha256.toLowerCase()) stop(`${name}: its checksum does not match ai.json`);
}

// Put each file in the AI bucket (a file with the same name is replaced)
console.log(`Uploading to the bucket "${aiBucket()}" the ${filesWay()} way`);
for (const name of AI_ALLOWED) {
  await sendFileFrom(aiBucket(), name, files[name], AI_CONTENT_TYPES[name]);
  console.log(`Stored ${name} (${fs.statSync(files[name]).size} bytes)`);
}

console.log('Done.');
