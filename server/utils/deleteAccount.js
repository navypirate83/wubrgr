/* =====================================================================
   DELETING AN ACCOUNT AND EVERYTHING IN IT
   One place that knows everything an account owns, so the two ways an
   account can be deleted (the person deleting their own, in routes/auth.js,
   and an admin deleting someone's, in routes/admin.js) remove exactly the same
   things: binders and their cards, lists and their cards, decks and their
   cards, PRISM sets, every sign-in, any waiting password-reset code, and the
   account itself. It cannot be undone.
   (Nothing in a person's own Google Drive is touched: the server has no
   access to it.)
   ===================================================================== */

import { addDeletedLogins, deleteUserRow, userRefreshTokens } from '../db/accounts.js';
import PrismSet from '../models/PrismSet.js';

// "owner" is the account's _id
export async function deleteAccountAndData(owner) {
  // First, remember the fingerprints of the account's logins (and nothing else about it), so a device still
  // holding one is told "this account was deleted" instead of a plain "please sign in". If this can't be
  // written, the delete still goes ahead: the device is then just asked to sign in.
  try {
    await addDeletedLogins(await userRefreshTokens(String(owner)));
  } catch { /* see above */ }
  // PRISM sets are still kept in MongoDB (they move in a later piece)
  await PrismSet.deleteMany({ owner });
  // The account's row. Postgres removes everything that belongs to it in the same step: its settings, logins,
  // reset codes, binders, lists and decks and all their cards.
  await deleteUserRow(String(owner));
}
