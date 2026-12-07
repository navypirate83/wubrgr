/* =====================================================================
   TURNING TEXT INTO NUMBERS ("embeddings")
   Asks Cloudflare's AI to turn each piece of text into 384 numbers that
   stand for what it means: texts that mean similar things get similar
   numbers. Used for the Help chunks and for a person's search question
   (both MUST use the same model, or the numbers can't be compared).

   Needs two settings (in server/.env, and in Render's Environment):
     CF_AI_ACCOUNT_ID   the Cloudflare account's id
     CF_AI_TOKEN        a "Workers AI" API token (a password for this one job)
   Neither is ever written to a log or sent anywhere but Cloudflare.
   ===================================================================== */

// The model, and how many numbers it gives back for each text
const MODEL = '@cf/baai/bge-small-en-v1.5';
export const DIMENSIONS = 384;
// Cloudflare takes several texts in one request; this many at a time
const BATCH = 50;
// Give up on a request that hasn't answered after this long
const TIMEOUT_MS = 30_000;

// Are the two Cloudflare settings there?
export function embeddingConfigured() {
  return Boolean(process.env.CF_AI_ACCOUNT_ID && process.env.CF_AI_TOKEN);
}

// Give back one list of numbers for each text, in the same order
export async function embed(texts) {
  if (texts.length === 0) return [];
  if (!embeddingConfigured()) throw new Error('The AI settings (CF_AI_ACCOUNT_ID and CF_AI_TOKEN) are missing');
  const address = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.CF_AI_ACCOUNT_ID)}/ai/run/${MODEL}`;

  const all = [];
  for (let start = 0; start < texts.length; start += BATCH) {
    const batch = texts.slice(start, start + BATCH);
    const response = await fetch(address, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.CF_AI_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: batch }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const reply = await response.json().catch(() => null);
    // Make sure the answer really is what was asked for before anything is saved
    const numbers = reply?.result?.data;
    if (!response.ok || !Array.isArray(numbers) || numbers.length !== batch.length || numbers.some((n) => n?.length !== DIMENSIONS)) {
      throw new Error(`The AI service did not give a usable answer (status ${response.status})`);
    }
    all.push(...numbers);
  }
  return all;
}
