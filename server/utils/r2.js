/* =====================================================================
   FILE STORAGE (Cloudflare R2)
   The scanner's training photos and AI files are kept as FILES in
   Cloudflare R2, not in the database. R2 speaks the same "S3" language as
   Amazon's file storage, so each request is signed with an access key and
   sent over the web (the small "aws4fetch" library does the signing).
   Four settings (in .env locally, and in Render's settings) say where and how:
     R2_ACCOUNT_ID         the account's id (the address is <id>.r2.cloudflarestorage.com)
     R2_ACCESS_KEY_ID      } the key made in Cloudflare (R2, Manage API tokens): it can
     R2_SECRET_ACCESS_KEY  } only read and write the two buckets below, nothing else
     R2_TRAINING_BUCKET    where the training photos are (default "wubrgr-training")
     R2_AI_BUCKET          where the AI scanner files are (default "wubrgr-ai")
   Without the first three, storageIsConfigured() is false and the routes that
   need files answer "not set up".
   The files are never public: only this server can reach them, and the routes
   check who is asking first (see routes/training.js and routes/aiFiles.js).
   ===================================================================== */

import { AwsClient } from 'aws4fetch';

// Where the two kinds of file live
export const trainingBucket = () => process.env.R2_TRAINING_BUCKET || 'wubrgr-training';
export const aiBucket = () => process.env.R2_AI_BUCKET || 'wubrgr-ai';

// Is file storage set up on this server?
export function storageIsConfigured() {
  return Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
}

// The signer, made when first needed (the settings are read at that moment)
function signer() {
  return new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
    // A hiccup on their side is tried again twice, quickly (the library's usual ten tries with growing waits would hold a request up for minutes)
    retries: 2,
    initRetryMs: 200,
  });
}

// The address of one file: the account's address, then the bucket, then the file's name
function addressOf(bucket, key) {
  const name = key.split('/').map(encodeURIComponent).join('/');
  return `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${name}`;
}

// R2 answered with something other than "fine": say so (with its status, never anything secret)
class StorageError extends Error {
  constructor(what, status) {
    super(`File storage ${what} answered ${status}`);
    this.name = 'StorageError';
    this.status = status;
  }
}

// Put one file (a Buffer) in a bucket. It replaces any file with the same name.
export async function putFile(bucket, key, bytes, contentType) {
  const response = await signer().fetch(addressOf(bucket, key), {
    method: 'PUT',
    body: bytes,
    headers: { 'Content-Type': contentType },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new StorageError('saving a file', response.status);
}

// Open one file for reading. Gives the web "Response" (so it can be streamed), or null when there is no such file.
export async function openFile(bucket, key) {
  const response = await signer().fetch(addressOf(bucket, key), { method: 'GET', signal: AbortSignal.timeout(120000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new StorageError('reading a file', response.status);
  return response;
}

// Delete one file (fine if it is already gone)
export async function deleteFile(bucket, key) {
  const response = await signer().fetch(addressOf(bucket, key), { method: 'DELETE', signal: AbortSignal.timeout(30000) });
  if (!response.ok && response.status !== 404) throw new StorageError('deleting a file', response.status);
}
