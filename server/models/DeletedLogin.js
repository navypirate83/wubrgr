/* =====================================================================
   THE DELETED LOGIN MODEL
   When an account is deleted, its other devices still hold a "stay signed
   in" token. Without this record the server could only say "please sign in",
   and those devices would keep the deleted account's binders on screen. So
   the fingerprint (never the token itself) of every login the account had is
   kept for a while, with NOTHING else: no name, no email, no account id.
   When one of those logins is used again, the answer is "this account was
   deleted", and the device clears what it holds (see routes/auth.js).
   Rows delete themselves when the original login would have run out anyway
   (60 days at most).
   ===================================================================== */

import mongoose from 'mongoose';
import { COLLECTIONS } from './collectionNames.js';

const deletedLoginSchema = new mongoose.Schema(
  {
    // The fingerprint of the token (SHA-256, the same kind RefreshToken keeps)
    tokenHash: { type: String, required: true, unique: true, maxlength: 128 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// A "self-destruct date": MongoDB deletes each row once its expiresAt passes
deletedLoginSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('DeletedLogin', deletedLoginSchema, COLLECTIONS.deletedLogin);
