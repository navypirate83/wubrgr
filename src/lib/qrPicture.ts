/* =====================================================================
   THE QR CODE AS A PICTURE FILE (plain TypeScript)
   Two jobs, both used by the share window:
   1. qrSquares(text) works out which little squares of the QR code are
      dark (the QrCode component draws them on screen).
   2. qrPng(text) turns the same squares into a real .png picture file's
      bytes, black on white with a clear white border (a camera needs the
      border to find the code). It is written by hand here so the phone
      and the website make exactly the same picture without an extra
      library. PNG files are a few labelled chunks; the picture's own
      data is stored without squashing it, which is fine for a small
      black-and-white square.
   ===================================================================== */

import qrcode from 'qrcode-generator';

// The grid of squares for this text: how many per side, and whether the
// square at (row, column) is dark
export function qrSquares(value: string): { count: number; isDark: (row: number, column: number) => boolean } {
  // 0 = pick the smallest size that fits; "M" = still readable with about 15% of it smudged
  const code = qrcode(0, 'M');
  code.addData(value);
  code.make();
  return { count: code.getModuleCount(), isDark: (row, column) => code.isDark(row, column) };
}

// A table that makes the "checksum" numbers PNG chunks carry, built once
const CRC_TABLE = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

// The checksum of some bytes (PNG uses it to notice a damaged file)
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Write a number as 4 bytes, biggest end first (the way PNG wants them)
function four(n: number): number[] {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}

// One labelled chunk: length, 4-letter name, data, checksum
function chunk(name: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) body[i] = name.charCodeAt(i);
  body.set(data, 4);
  const out = new Uint8Array(8 + data.length + 4);
  out.set(four(data.length), 0);
  out.set(body, 4);
  out.set(four(crc32(body)), 8 + data.length);
  return out;
}

// Wrap bytes the way PNG's "zlib" layer wants, without squashing them:
// a 2-byte header, blocks of at most 65535 bytes, and a closing checksum
function zlibStored(raw: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  let at = 0;
  out[at++] = 0x78;
  out[at++] = 0x01;
  for (let b = 0; b < blocks; b++) {
    const start = b * 65535;
    const size = Math.min(65535, raw.length - start);
    out[at++] = b === blocks - 1 ? 1 : 0;           // 1 marks the last block
    out[at++] = size & 255; out[at++] = size >> 8;
    out[at++] = ~size & 255; out[at++] = (~size >> 8) & 255;
    out.set(raw.subarray(start, start + size), at);
    at += size;
  }
  // The closing checksum ("Adler-32") of the original bytes
  let a = 1, b2 = 0;
  for (let i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b2 = (b2 + a) % 65521; }
  out.set(four(((b2 << 16) | a) >>> 0), at);
  return out;
}

// The finished .png file's bytes for this text. Each square is 10 dots wide
// and the border is 4 squares, the width the QR standard asks for.
export function qrPng(value: string): Uint8Array {
  const { count, isDark } = qrSquares(value);
  const scale = 10;
  const border = 4;
  const side = (count + border * 2) * scale;
  // One byte per dot (0 = black, 255 = white), each row starting with a 0 "no filter" byte
  const raw = new Uint8Array((side + 1) * side).fill(255);
  for (let y = 0; y < side; y++) {
    raw[y * (side + 1)] = 0;
    const row = Math.floor(y / scale) - border;
    if (row < 0 || row >= count) continue;
    for (let x = 0; x < side; x++) {
      const column = Math.floor(x / scale) - border;
      if (column >= 0 && column < count && isDark(row, column)) raw[y * (side + 1) + 1 + x] = 0;
    }
  }
  // The header says: this wide, this tall, 8 bits per dot, greyscale
  const header = new Uint8Array([...four(side), ...four(side), 8, 0, 0, 0, 0]);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),   // the PNG file signature
    chunk('IHDR', header),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const file = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) { file.set(part, at); at += part.length; }
  return file;
}
