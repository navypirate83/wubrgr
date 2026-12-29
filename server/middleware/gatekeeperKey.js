/* =====================================================================
   THE GATEKEEPER'S UPLOAD KEY
   The owner's computer has no login when it runs by itself, so it sends a
   secret key in a header instead. The key can do ONE thing: add a run's
   results. Without the GATEKEEPER_KEY setting on the server, the route
   does not exist at all.
   ===================================================================== */

import { timingSafeEqual } from 'node:crypto';

export function requireGatekeeperKey(req, res, next) {
  const wanted = process.env.GATEKEEPER_KEY ?? '';
  if (wanted.length < 32) return res.status(404).json({ error: 'Route not found' });
  const a = Buffer.from(String(req.get('x-gatekeeper-key') ?? ''));
  const b = Buffer.from(wanted);
  // Compared in a way that takes the same time however many letters match
  if (a.length !== b.length || !timingSafeEqual(a, b)) return res.status(401).json({ error: 'Not allowed' });
  return next();
}
