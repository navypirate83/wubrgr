/* =====================================================================
   THE ON/OFF SWITCH FOR THE GOOGLE DRIVE BACKUP
   OFF since version 2.5.0: the backup is hidden while we decide whether
   to build it better or drop it. With this off:
   - no screen offers Google sign-in or mentions the backup
   - the app never reads or writes Google Drive, and never loads Google's
     sign-in code
   - everything is kept on the device (and in your WUBRG'r account when
     you're logged in)
   Nothing is deleted, on the device or in anyone's Drive. The Drive code
   is all still here; turning this to true brings it back, but fix it
   first: it did not work for people logged in to an account.
   ===================================================================== */

// The switch. (": boolean" lets the code on both sides of it still be checked.)
export const DRIVE_BACKUP_ENABLED: boolean = false;
