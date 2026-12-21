/* =====================================================================
   THE CHAT DOOR (/mcp)
   The one address a chat assistant (like Claude) talks to once a person has
   allowed it (see routes/oauth.js). It speaks MCP over plain web requests
   ("Streamable HTTP"). Every request must carry a chat token (checked in
   app.js by middleware/mcpAuth.js before this file runs), which says which
   account allowed it.
   Most of its tools only look. A few can change a deck, and only when the
   person has switched that on in the app (see utils/mcpDeckEdit.js).
   It keeps no memory between requests ("stateless"): each request gets a fresh
   set of tools made for that one account (utils/mcpDoor.js), answers, and is
   thrown away. Only POST is used; the other kinds of request get a polite "no".
   ===================================================================== */

import { Router } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { buildMcpServer } from '../utils/mcpDoor.js';
import { noteUnknownAbility } from '../utils/chatAudit.js';
import { connectionName } from '../db/oauth.js';
import log from '../utils/log.js';

const router = Router();

router.post('/', async (req, res) => {
  // Tools for the account that allowed this connection, and a one-request "plug" to answer through
  const server = buildMcpServer(req.user.sub, { grant: req.mcpGrant });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  // When the answer is done (or the caller leaves), tidy up
  res.on('close', () => {
    transport.close().catch(() => { /* already closed */ });
    server.close().catch(() => { /* already closed */ });
  });
  try {
    // A request for an ability that does not exist (like delete_deck) is turned away before any tool runs,
    // so its line in the activity log is written here
    const asked = req.body?.method === 'tools/call' ? req.body.params?.name : null;
    if (typeof asked === 'string' && !server.knowsTool(asked)) {
      await noteUnknownAbility(req.user.sub, asked, req.mcpGrant ? await connectionName(req.mcpGrant).catch(() => '') : '');
    }
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    // Only the kind of failure is logged, never what was asked
    log.error('mcp_request_failed', { name: err?.name });
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  }
});

// This door has no streams to open and no sessions to close
router.all('/', (req, res) => {
  res.set('Allow', 'POST').status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
});

export default router;
