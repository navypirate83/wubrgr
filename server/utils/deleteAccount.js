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

import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Binder from '../models/Binder.js';
import Card from '../models/Card.js';
import List from '../models/List.js';
import ListCard from '../models/ListCard.js';
import Deck from '../models/Deck.js';
import DeckCard from '../models/DeckCard.js';
import PrismSet from '../models/PrismSet.js';
import PasswordReset from '../models/PasswordReset.js';
import DeletedLogin from '../models/DeletedLogin.js';

// "owner" is the account's _id
export async function deleteAccountAndData(owner) {
  // First, remember the fingerprints of the account's logins (and nothing else about it), so a device still
  // holding one is told "this account was deleted" instead of a plain "please sign in". If this can't be
  // written, the delete still goes ahead: the device is then just asked to sign in.
  try {
    const logins = await RefreshToken.find({ user: owner }).select('tokenHash expiresAt').lean();
    if (logins.length > 0) {
      await DeletedLogin.insertMany(logins.map((l) => ({ tokenHash: l.tokenHash, expiresAt: l.expiresAt })), { ordered: false });
    }
  } catch { /* see above */ }
  await Promise.all([
    Card.deleteMany({ owner }),
    ListCard.deleteMany({ owner }),
    Binder.deleteMany({ owner }),
    List.deleteMany({ owner }),
    DeckCard.deleteMany({ owner }),
    Deck.deleteMany({ owner }),
    PrismSet.deleteMany({ owner }),
    RefreshToken.deleteMany({ user: owner }),
    PasswordReset.deleteMany({ user: owner }),
  ]);
  await User.deleteOne({ _id: owner });
}
