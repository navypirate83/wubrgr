/* =====================================================================
   SAVING THE QR CODE AS A PICTURE (website)
   Makes the .png file and has the browser save it, the same way the
   binder downloads work. (The phone has its own version, qrSave.ts.)
   ===================================================================== */

import { qrPng } from './qrPicture';

// Save the QR code for this link as "<name> QR code.png"
export async function saveQrPicture(value: string, name: string): Promise<void> {
  const file = new Blob([qrPng(value) as BlobPart], { type: 'image/png' });
  // The browser saves files from a link: make an invisible one, "click" it, clean up
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `${name.replace(/[\\/:*?"<>|]/g, '')} QR code.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
