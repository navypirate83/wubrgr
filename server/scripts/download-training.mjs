/* =====================================================================
   DOWNLOAD THE SCANNER TRAINING PHOTOS INTO A FOLDER
   Copies every photo the scanner's trainers sent (see routes/training.js) out
   of file storage (Cloudflare R2) into a folder on this computer, ready to be
   given to Claude. The records come from the Postgres table training_photos
   and the pictures from the R2 training bucket:
     <folder>/photos/<scan id>.jpg                         the pictures
     <folder>/labels.json                                  one entry per picture: what the scanner said,
                                                           what the right card was, what it read, timings
   Photos already in the folder are skipped, so it can be run again and again to
   fetch only the new ones (labels.json is rewritten each time).
   It only ever prints counts and file names, never an address or a key.
   The pictures are fetched with the R2 keys in server/.env when they are there,
   and otherwise with the Cloudflare sign-in ("npx wrangler login"): see
   scripts/lib/localFiles.mjs.
   To run it (from the server folder), the "--yes" is required so it never runs by accident:
     node scripts/download-training.mjs --yes
   Optional: "--to <folder>" (the default is scripts/catalogue/training in the project, which is never
   committed); "--test" uses the test database instead of the real one.
   ===================================================================== */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { trainingBucket } from '../utils/r2.js';
import { fetchFileTo, filesWay } from './lib/localFiles.mjs';

// Read the choices typed after the command
const args = process.argv.slice(2);
const useTestDb = args.includes('--test');
const toAt = args.indexOf('--to');
const here = path.dirname(fileURLToPath(import.meta.url));
const folder = path.resolve(toAt >= 0 && args[toAt + 1] ? args[toAt + 1] : path.join(here, '..', '..', 'scripts', 'catalogue', 'training'));

// A short message and a stop (the message never contains a secret)
function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!args.includes('--yes')) stop('Nothing done. This reads the database and writes files here; run it again with --yes to go ahead.');

// Connect. The address comes from .env and is never printed. The photos live in the LIVE database, so this
// reads LIVE_DATABASE_URL_UNPOOLED first (kept on this computer only; DATABASE_URL_UNPOOLED is now the
// dev branch). The older names are only a fallback for a computer that has no LIVE_ one. "--test" uses TEST_DATABASE_URL.
const address = useTestDb
  ? process.env.TEST_DATABASE_URL
  : process.env.LIVE_DATABASE_URL_UNPOOLED || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!address) stop('No database address is set in .env');
const client = new pg.Client({ connectionString: address.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full') });
await client.connect();
console.log(`Connected to the ${useTestDb ? 'TEST' : 'real'} database; fetching pictures the ${filesWay()} way`);

const { rows: photos } = await client.query('select * from training_photos order by saved_at asc');
await client.end();
fs.mkdirSync(path.join(folder, 'photos'), { recursive: true });

// A name that is safe to use as part of a file name
const safe = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'unknown';

const labels = [];
let fetched = 0;
for (const photo of photos) {
  // Named by the scan only (what it was is in labels.json), so a scan sent again replaces its own picture
  const name = `${safe(photo.scan_id)}.jpg`;
  const target = path.join(folder, 'photos', name);
  // A scan sent again (changed since) has a newer photo record: always take the newest copy
  const newer = !fs.existsSync(target) || fs.statSync(target).mtimeMs < new Date(photo.saved_at).getTime();
  if (newer) {
    if (!(await fetchFileTo(trainingBucket(), photo.object_key, target))) {
      console.error(`The picture for scan ${photo.scan_id} is missing from file storage; skipped.`);
      continue;
    }
    fetched += 1;
  }
  labels.push({
    file: `photos/${name}`,
    scanId: photo.scan_id,
    reason: photo.reason,
    said: photo.said,
    final: photo.final,
    reading: photo.reading,
    status: photo.status,
    card: photo.card,
    width: photo.width,
    height: photo.height,
    takenAt: photo.taken_at,
    timings: photo.timings,
    savedAt: new Date(photo.saved_at).toISOString(),
  });
}
fs.writeFileSync(path.join(folder, 'labels.json'), JSON.stringify(labels, null, 2));
console.log(`${photos.length} photos in the database, ${fetched} fetched now, saved in ${folder}`);
