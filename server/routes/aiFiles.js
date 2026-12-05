/* =====================================================================
   AI SCANNER FILE ROUTES (/ai/...)
   The website scanner's optional "AI art matching" needs four big files.
   They are kept as files in Cloudflare R2 (see utils/r2.js) and handed out ONLY to accounts with
   the aiscan right, and admins (app.js mounts this behind requireAuth AND
   requireAiScan, like PRISM).
   - GET /ai/ai.json   the list of the files: their sizes, checksums and when they were built
   - GET /ai/:file     one of the four files, streamed from file storage through this server
                       (the bucket is private: nothing can reach it except this route, after the check)
   Only the five names in utils/aiFileNames.js exist; any other name is a
   plain 404, so there is no way to ask for anything else. The answers are
   marked "private, no-store" so nothing in between (a shared cache) keeps a
   copy that other people could get.
   ===================================================================== */

import { Router } from 'express';
import { Readable } from 'node:stream';
import { aiBucket, openFile, storageIsConfigured } from '../utils/r2.js';
import { AI_ALLOWED, AI_CONTENT_TYPES } from '../utils/aiFileNames.js';
import { handleDbError } from '../middleware/errorHandler.js';

const router = Router();

// Send one stored file: ask file storage for it, say how long it is, then stream the bytes
async function sendFile(name, res) {
  if (!storageIsConfigured()) return res.status(503).json({ error: 'File storage is not set up on this server yet.' });
  try {
    const file = await openFile(aiBucket(), name);
    if (!file) return res.status(404).json({ error: 'File not found' });
    const length = file.headers.get('content-length');
    res.set({
      'Content-Type': AI_CONTENT_TYPES[name],
      ...(length ? { 'Content-Length': length } : {}),
      'Cache-Control': 'private, no-store',
    });
    const stream = Readable.fromWeb(file.body);
    // If file storage stops halfway, just end the answer (the app checks the size and tries again)
    stream.on('error', () => res.destroy());
    return stream.pipe(res);
  } catch (err) {
    return handleDbError(err, res);
  }
}

// One route covers ai.json and the four files; the name must be on the list exactly
router.get('/:file', (req, res) => {
  const name = req.params.file;
  if (!AI_ALLOWED.includes(name)) return res.status(404).json({ error: 'File not found' });
  return sendFile(name, res);
});

export default router;
