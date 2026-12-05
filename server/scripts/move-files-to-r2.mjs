/* =====================================================================
   MOVE THE SCANNER'S FILES FROM MONGODB TO CLOUDFLARE R2 (a one-time move)
   The training photos and the AI scanner files used to live in MongoDB
   (GridFS). This copies them out into file storage (Cloudflare R2) and
   writes each photo's record into the Postgres table training_photos. It
   only READS MongoDB (nothing is changed or deleted there).
   For every file it: downloads it from MongoDB, uploads it to R2, then
   downloads it BACK from R2 and checks the size and checksum match. At the
   end it prints counts only (never an address, a key or a person's detail).
   A photo whose account no longer exists is kept with no owner.
   Practice first (reads MongoDB, writes nothing):
     node scripts/move-files-to-r2.mjs --dry-run
   Then really move (--yes is required; it refuses if the Postgres photo table
   already has rows, unless --replace is given, which empties it first):
     node scripts/move-files-to-r2.mjs --yes
   The Postgres side is the REAL database by default; "--target test" uses the
   test copy. The files go to the buckets named in .env (R2_TRAINING_BUCKET and
   R2_AI_BUCKET), by the keys in .env or the Cloudflare sign-in (see
   scripts/lib/localFiles.mjs).
   ===================================================================== */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import pg from 'pg';
import { COLLECTIONS } from '../models/collectionNames.js';
import { AI_ALLOWED, AI_CONTENT_TYPES } from '../utils/aiFileNames.js';
import { aiBucket, trainingBucket } from '../utils/r2.js';
import { fetchFileTo, filesWay, sendFileFrom } from './lib/localFiles.mjs';

// Read the choices typed after the command
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const yes = args.includes('--yes');
const replace = args.includes('--replace');
const targetAt = args.indexOf('--target');
const target = targetAt >= 0 ? args[targetAt + 1] : 'real';

// A short message and a stop (the message never contains a secret)
function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!['test', 'real'].includes(target)) stop('--target must be test or real');
if (!dryRun && !yes) stop('Nothing done. This writes to file storage and Postgres; run again with --yes to go ahead (or --dry-run to practise without writing).');
if (!process.env.MONGODB_URI) stop('MONGODB_URI is missing from server/.env');
const address = target === 'real' ? process.env.DATABASE_URL_UNPOOLED : process.env.TEST_DATABASE_URL;
if (!address) stop(`${target === 'real' ? 'DATABASE_URL_UNPOOLED' : 'TEST_DATABASE_URL'} is missing from server/.env`);

console.log(dryRun ? 'PRACTICE RUN: nothing will be written.' : `Moving the files: Postgres ${target.toUpperCase()} database, file storage the ${filesWay()} way.`);
await mongoose.connect(process.env.MONGODB_URI);
console.log(`Reading MongoDB database "${mongoose.connection.name}" (read only).`);
const client = new pg.Client({ connectionString: address.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full') });
await client.connect();

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wubgr-move-'));
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const problems = [];
const report = { training: { read: 0, moved: 0, noOwner: 0, verified: 0 }, ai: { read: 0, moved: 0, verified: 0 } };

// Pull one GridFS file out of MongoDB into a temp file on this computer
async function pullFromMongo(bucket, file, name) {
  const to = path.join(temp, name);
  await new Promise((resolve, reject) => {
    bucket.openDownloadStream(file._id).pipe(fs.createWriteStream(to)).on('error', reject).on('finish', resolve);
  });
  return to;
}

// Upload a file, then fetch it back and check it is the same file (same size and same checksum)
async function putAndCheck(storageBucket, key, local, contentType, label) {
  await sendFileFrom(storageBucket, key, local, contentType);
  const back = path.join(temp, `back-${crypto.randomBytes(4).toString('hex')}`);
  const got = await fetchFileTo(storageBucket, key, back);
  const same = got && fs.statSync(back).size === fs.statSync(local).size && sha(back) === sha(local);
  fs.rmSync(back, { force: true });
  if (!same) problems.push(`${label}: the copy in file storage does not match`);
  return same;
}

/* ---------- the training photos ---------- */

if (!dryRun) {
  const have = (await client.query('select count(*)::int as n from training_photos')).rows[0].n;
  if (have > 0 && !replace) stop('The Postgres photo table already has rows. Run again with --replace to empty it first.');
  if (replace) await client.query('delete from training_photos');
}
const accounts = new Set((await client.query('select id from users')).rows.map((row) => row.id));
const photoBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: COLLECTIONS.trainingBucket });
for (const file of await photoBucket.find({}).sort({ uploadDate: 1 }).toArray()) {
  report.training.read += 1;
  const meta = file.metadata ?? {};
  const owner = typeof meta.owner === 'string' && accounts.has(meta.owner) ? meta.owner : null;
  if (owner === null) report.training.noOwner += 1;
  if (dryRun) continue;
  try {
    const local = await pullFromMongo(photoBucket, file, `photo-${report.training.read}.jpg`);
    const key = `photos/${crypto.randomBytes(12).toString('hex')}.jpg`;
    if (!(await putAndCheck(trainingBucket(), key, local, 'image/jpeg', `photo ${report.training.read}`))) continue;
    report.training.verified += 1;
    await client.query(
      `insert into training_photos (owner, scan_id, reason, status, said, final, reading, card, timings, width, height, taken_at, object_key, bytes, saved_at)
       values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, $12, $13, $14, $15)`,
      [
        owner, String(meta.scanId ?? ''), meta.reason, String(meta.status ?? ''),
        meta.said ? JSON.stringify(meta.said) : null, meta.final ? JSON.stringify(meta.final) : null,
        JSON.stringify(meta.reading ?? {}), meta.card ? JSON.stringify(meta.card) : null, JSON.stringify(meta.timings ?? {}),
        meta.width ?? null, meta.height ?? null, meta.takenAt ?? null, key, file.length, meta.savedAt ?? file.uploadDate,
      ],
    );
    report.training.moved += 1;
    fs.rmSync(local, { force: true });
  } catch (err) {
    problems.push(`photo ${report.training.read}: ${String(err.message).slice(0, 160)}`);
  }
}

/* ---------- the AI scanner files ---------- */

const aiFiles = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: COLLECTIONS.aiFilesBucket });
for (const name of AI_ALLOWED) {
  const [file] = await aiFiles.find({ filename: name }).sort({ uploadDate: -1 }).limit(1).toArray();
  if (!file) { problems.push(`${name}: not found in MongoDB`); continue; }
  report.ai.read += 1;
  if (dryRun) continue;
  try {
    const local = await pullFromMongo(aiFiles, file, name);
    if (await putAndCheck(aiBucket(), name, local, AI_CONTENT_TYPES[name], name)) report.ai.verified += 1;
    report.ai.moved += 1;
    fs.rmSync(local, { force: true });
  } catch (err) {
    problems.push(`${name}: ${String(err.message).slice(0, 160)}`);
  }
}

/* ---------- the report ---------- */

console.log(`\nTraining photos: ${report.training.read} read, ${report.training.moved} moved, ${report.training.verified} checked back, ${report.training.noOwner} with no owner`);
console.log(`AI files: ${report.ai.read} read, ${report.ai.moved} moved, ${report.ai.verified} checked back`);
if (problems.length > 0) {
  console.log(`\n${problems.length} PROBLEM(S):`);
  for (const line of problems.slice(0, 30)) console.log(`  ${line}`);
}
const complete = !dryRun && problems.length === 0 && report.training.moved === report.training.read && report.ai.moved === report.ai.read
  && report.training.verified === report.training.read && report.ai.verified === report.ai.read;
console.log(dryRun ? '\nPractice run finished.' : complete ? '\nDONE: everything moved and every file checked back.' : '\nFINISHED WITH PROBLEMS: see above.');
if (!dryRun && !complete) process.exitCode = 1;

fs.rmSync(temp, { recursive: true, force: true });
await client.end();
await mongoose.disconnect();
