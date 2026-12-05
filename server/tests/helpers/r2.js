/* =====================================================================
   A MAKE-BELIEVE FILE STORAGE FOR TESTS
   fakeR2() catches every request the server would send to Cloudflare R2
   (saving, reading and deleting a file), keeps the files in memory and
   answers the way R2 does, so no test ever reaches the real thing. It also
   remembers each request's headers, so a test can check they were signed.
   ===================================================================== */

import { jest } from '@jest/globals';

// Starts the fake. Gives { files, requests, put }:
//   files:    a Map from "bucket/file name" to { body (a Buffer), type }
//   requests: what was asked, in order: { method, path, authorization }
//   put:      puts a file in directly (to set a test up)
// "failWith" makes every request answer with that status instead (to test what happens when R2 is down).
export function fakeR2({ failWith = null } = {}) {
  const files = new Map();
  const requests = [];
  const real = globalThis.fetch;
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    // Anything that isn't a request to R2 goes where it was meant to
    if (!url.hostname.endsWith('.r2.cloudflarestorage.com')) return real(input, init);
    const path = decodeURIComponent(url.pathname.slice(1));
    requests.push({ method: request.method, path, authorization: request.headers.get('authorization') ?? '' });
    if (failWith) return new Response(null, { status: failWith });
    if (request.method === 'PUT') {
      files.set(path, { body: Buffer.from(await request.arrayBuffer()), type: request.headers.get('content-type') });
      return new Response(null, { status: 200 });
    }
    if (request.method === 'GET') {
      const file = files.get(path);
      return file
        ? new Response(file.body, { status: 200, headers: { 'content-length': String(file.body.length) } })
        : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
    }
    if (request.method === 'DELETE') {
      files.delete(path);
      return new Response(null, { status: 204 });
    }
    return new Response('', { status: 405 });
  });
  return { files, requests, put: (path, body, type = 'application/octet-stream') => files.set(path, { body: Buffer.from(body), type }) };
}
