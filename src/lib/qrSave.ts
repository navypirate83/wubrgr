/* =====================================================================
   SAVING THE QR CODE AS A PICTURE (phones)
   Makes the .png file in the app's temporary folder, then opens the
   phone's Share menu, where it can be saved to Photos or Files, sent in
   a message, and so on. (The website has its own version, qrSave.web.ts.)
   ===================================================================== */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { qrPng } from './qrPicture';

// Save the QR code for this link as "<name> QR code.png"
export async function saveQrPicture(value: string, name: string): Promise<void> {
  const file = new File(Paths.cache, `${name.replace(/[\\/:*?"<>|]/g, '')} QR code.png`);
  // A file of the same name from earlier would make "create" fail, so remove it first
  if (file.exists) file.delete();
  file.create();
  file.write(qrPng(value));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { dialogTitle: `Save the QR code for ${name}`, mimeType: 'image/png', UTI: 'public.png' });
  }
}
