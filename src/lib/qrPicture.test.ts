// Tests: the QR code picture file (lib/qrPicture.ts) is a real, readable .png
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync, crc32 } from 'node:zlib';
import { qrPng, qrSquares } from './qrPicture.ts';

// Split a png into its chunks, checking every checksum on the way
function chunksOf(file: Uint8Array): Record<string, Buffer> {
  const buffer = Buffer.from(file);
  assert.deepEqual([...buffer.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const found: Record<string, Buffer> = {};
  let at = 8;
  while (at < buffer.length) {
    const size = buffer.readUInt32BE(at);
    const name = buffer.toString('latin1', at + 4, at + 8);
    const data = buffer.subarray(at + 8, at + 8 + size);
    assert.equal(buffer.readUInt32BE(at + 8 + size), crc32(buffer.subarray(at + 4, at + 8 + size)), `${name} checksum`);
    found[name] = data;
    at += 12 + size;
  }
  return found;
}

test('the picture is a valid png whose dots match the QR squares', () => {
  const link = 'https://wubrgr.navypirate83.com/share/abcdefghijklmnopqrstuv';
  const found = chunksOf(qrPng(link));
  const { count, isDark } = qrSquares(link);
  const side = (count + 8) * 10;
  // Header: width, height, 8 bits, greyscale
  assert.equal(found.IHDR.readUInt32BE(0), side);
  assert.equal(found.IHDR.readUInt32BE(4), side);
  assert.equal(found.IHDR[8], 8);
  assert.equal(found.IHDR[9], 0);
  // Dots: unpack and compare every square's middle dot with the QR grid
  const raw = inflateSync(found.IDAT);
  assert.equal(raw.length, (side + 1) * side);
  const dot = (x: number, y: number) => raw[y * (side + 1) + 1 + x];
  assert.equal(dot(2, 2), 255);   // the border is white
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      assert.equal(dot((column + 4) * 10 + 5, (row + 4) * 10 + 5), isDark(row, column) ? 0 : 255);
    }
  }
});
