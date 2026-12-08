/* =====================================================================
   SHARE LINK ROUTES
   Two sets of routes, mounted separately in app.js:
   - /shares   the OWNER's (signed in): what am I sharing, share this,
               stop sharing this
       GET    /shares                    my share links
       POST   /shares  { kind, itemId }  share a binder, list or deck
       DELETE /shares/:kind/:itemId      stop sharing it
   - /shared   the VISITOR's (no sign-in): look through a link
       GET    /shared/:token             the name, username and cards
   ===================================================================== */

import { Router } from 'express';
import { SHARE_KINDS, createShare, deleteShare, listShares, readShared } from '../db/shares.js';
import { findUserById } from '../db/accounts.js';
import { handleDbError } from '../middleware/errorHandler.js';

const notFound = (res) => res.status(404).json({ error: 'Not found' });

/* ---------- the owner's routes ---------- */

export const sharesRouter = Router();

sharesRouter.get('/', async (req, res) => {
  try {
    return res.json(await listShares(req.user.sub));
  } catch (err) {
    return handleDbError(err, res);
  }
});

sharesRouter.post('/', async (req, res) => {
  const { kind, itemId } = req.body ?? {};
  if (!SHARE_KINDS.includes(kind) || typeof itemId !== 'string') return res.status(400).json({ error: 'kind and itemId are required' });
  try {
    // Visitors see the username, so one that is still the email address can't be used
    const account = await findUserById(req.user.sub);
    if (account.username.includes('@')) return res.status(409).json({ error: 'Pick a username first' });
    const share = await createShare(req.user.sub, kind, itemId);
    if (!share) return notFound(res);
    return res.status(201).json(share);
  } catch (err) {
    return handleDbError(err, res);
  }
});

sharesRouter.delete('/:kind/:itemId', async (req, res) => {
  if (!SHARE_KINDS.includes(req.params.kind)) return notFound(res);
  try {
    await deleteShare(req.user.sub, req.params.kind, req.params.itemId);
    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res);
  }
});

/* ---------- the visitor's route ---------- */

export const sharedRouter = Router();

sharedRouter.get('/:token', async (req, res) => {
  // Never kept by anything in between, so "Stop sharing" takes effect at once
  res.set('Cache-Control', 'no-store');
  try {
    const shared = await readShared(req.params.token);
    if (!shared) return notFound(res);
    return res.json(shared);
  } catch (err) {
    return handleDbError(err, res);
  }
});
