/* =====================================================================
   TALKING TO THE MAGIC RULES SERVER (an outside MCP server: "mtg-oracle")
   MCP is a standard way for a program to ask another program for things.
   Here this server is the ASKER (an "MCP client") and mtg-oracle is the
   outside program (an "MCP server") that knows the Magic: The Gathering
   Comprehensive Rules. We start it as a helper program, talk to it through
   its standard input and output ("stdio"), and ask it for rules by number,
   by keyword or by word.
   On its very first start mtg-oracle downloads the rules from the internet
   into a folder called .mtg-oracle in the home folder. It says when it has
   finished, so we wait for that before asking anything (asking sooner just
   gets "No rules found").
   Only the three rules tools are used (lookup_rule, get_keyword,
   get_glossary). Its card and combo tools are never called.
   ===================================================================== */

import { createRequire } from 'node:module';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { log } from './log.js';

// The ONLY three tools of the helper this app may use. The helper offers 14 (cards, prices, combos and more);
// anything not on this list is refused here, before it is ever sent to the helper.
export const ALLOWED_TOOLS = ['lookup_rule', 'get_keyword', 'get_glossary'];

// The rules helper isn't ready (still downloading, couldn't start, or has stopped)
export class RulesDown extends Error {}

// How long one request to the helper may take, and how long a question will wait for the first download
const CALL_TIMEOUT_MS = 15_000;
const READY_WAIT_MS = 25_000;
// How long the helper may take to get ready at all (the very first start downloads the rules)
const READY_LIMIT_MS = 180_000;

// The helper's own messages that say the rules are in place, or that they couldn't be fetched
const READY_LINES = [/\[rules\] Ingested \d+ rules/, /Rules data is fresh/];
const FAILED_LINE = /Rules pipeline failed/;

// The one running helper (null until it is started)
let running = null;

// Start the helper and give back { client, ready }. "ready" finishes once the rules are in place.
function start() {
  // The helper is a normal Node program inside our own node_modules: run it with the same Node as this server
  const script = createRequire(import.meta.url).resolve('mtg-oracle');
  const transport = new StdioClientTransport({ command: process.execPath, args: [script], stderr: 'pipe' });
  const client = new Client({ name: 'wubrgr-rules', version: '1.0.0' });

  // Watch what the helper says about itself, to know when the rules are in place
  let finish;
  const ready = new Promise((resolve, reject) => {
    finish = { resolve, reject };
    setTimeout(() => reject(new RulesDown('The rules took too long to load')), READY_LIMIT_MS).unref();
  });
  ready.catch(() => {});
  let heard = '';
  transport.stderr?.on('data', (chunk) => {
    heard = (heard + chunk.toString()).slice(-4000);
    if (READY_LINES.some((line) => line.test(heard))) finish.resolve();
    if (FAILED_LINE.test(heard)) finish.reject(new RulesDown('The rules could not be downloaded'));
  });

  // If the helper stops, forget it so the next question starts a new one
  transport.onclose = () => {
    if (running?.client === client) running = null;
    finish.reject(new RulesDown('The rules helper stopped'));
  };

  const connected = client.connect(transport).catch((err) => {
    if (running?.client === client) running = null;
    finish.reject(new RulesDown(`The rules helper could not start: ${err.message}`));
    throw new RulesDown(err.message);
  });
  return { client, ready, connected, transport };
}

// The running helper, starting one if there isn't one
function helper() {
  if (!running) running = start();
  return running;
}

// Start the helper in the background when the server starts, so the first question doesn't have to wait for it
export function warmUpRules() {
  if (process.env.RULES_SEARCH === 'off') return;
  try {
    const { ready, connected } = helper();
    connected.catch((err) => log.warn('rules_helper_failed', { message: err.message }));
    ready.then(
      () => log.info('rules_helper_ready'),
      (err) => log.warn('rules_helper_not_ready', { message: err.message }),
    );
  } catch (err) {
    log.warn('rules_helper_failed', { message: err.message });
  }
}

// Stop the helper (when this server stops)
export async function closeRules() {
  const current = running;
  running = null;
  await current?.client.close().catch(() => {});
}

// Ask one of the helper's tools something and give back the text it answered ('' if it had nothing)
export async function callOracle(tool, args) {
  // Refuse any tool that is not on the allowed list (the scope limit), without even starting the helper
  if (!ALLOWED_TOOLS.includes(tool)) throw new Error(`The tool "${tool}" is not allowed here`);
  const current = helper();
  try {
    await current.connected;
    // Wait for the rules to be in place, but not so long that the person gives up
    await Promise.race([
      current.ready,
      new Promise((_, reject) => setTimeout(() => reject(new RulesDown('The rules are still loading')), READY_WAIT_MS).unref()),
    ]);
    const reply = await current.client.callTool({ name: tool, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS });
    if (reply.isError) return '';
    return (reply.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n');
  } catch (err) {
    if (err instanceof RulesDown) throw err;
    // A timeout or a closed connection means the helper isn't usable right now
    if (/timed out|closed|not connected/i.test(err.message)) throw new RulesDown(err.message);
    log.warn('rules_tool_failed', { tool, message: err.message });
    return '';
  }
}
