/* =====================================================================
   BUILD THE TWO-CARD COMBO LIST (run by the daily publish, see
   .github/workflows/deploy.yml)
   Downloads Commander Spellbook's bulk combo file once (the way they ask apps
   to use their data: one file, about once a day, instead of many website
   calls), keeps only the two-card combos (see server/utils/comboFile.js) and
   writes a small file, two-card.json (about 0.7 MB), that the server reads.
   Usage:  node scripts/combos/build-combos.mjs <folder to write into> [--from <file already downloaded>]
   - A new User-Agent names us, as they ask.
   - If the file is missing, broken or looks wrong (fewer combos than a real one
     has), nothing is written and the script FAILS, so the daily publish keeps
     yesterday's list instead (see the workflow).
   ===================================================================== */

import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { looksRight, publishedList, readTwoCardCombos } from '../../server/utils/comboFile.js';

// Their bulk file, and who we are when we ask for it
const BULK_FILE = 'https://json.commanderspellbook.com/variants.json.gz';
const USER_AGENT = 'WUBRGr/1.0 (+https://github.com/navypirate83/wubrgr)';

const [outDir, flag, localFile] = process.argv.slice(2);
if (!outDir) {
  console.error('Say which folder to write into, like: node scripts/combos/build-combos.mjs combo-new');
  process.exit(1);
}

// The file's bytes: from a copy already on this computer (for testing), or downloaded
async function source() {
  if (flag === '--from' && localFile) return createReadStream(localFile);
  const reply = await fetch(BULK_FILE, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!reply.ok || !reply.body) throw new Error(`Commander Spellbook's file answered ${reply.status}`);
  return Readable.fromWeb(reply.body);
}

const started = Date.now();
const read = await readTwoCardCombos(await source());
const list = publishedList(read);
console.log(`Read ${read.total} combos, kept ${list.count} two-card combos (file version ${read.sourceVersion}, made ${read.sourceTimestamp}) in ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (!looksRight(list)) {
  console.error('The list does not look right (too few combos or odd entries): nothing written, so the old list stays.');
  process.exit(1);
}
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'two-card.json'), JSON.stringify(list));
console.log(`Wrote ${join(outDir, 'two-card.json')}`);
