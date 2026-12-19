import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function png(size, rgba) {
  const row = Buffer.alloc(size * 4 + 1);
  const raw = [];
  for (let y = 0; y < size; y += 1) {
    row[0] = 0;
    for (let x = 0; x < size; x += 1) {
      const pixel = rgba(x, y, size);
      row.set(pixel, 1 + x * 4);
    }
    raw.push(Buffer.from(row));
  }
  const data = deflateSync(Buffer.concat(raw));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", data),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), 8 + data.length);
  return out;
}

function crc(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let bit = 0; bit < 8; bit += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function pixel(x, y, size) {
  const cx = size / 2;
  const cy = size / 2;
  const dx = (x - cx) / (size * 0.34);
  const dy = (y - cy) / (size * 0.28);
  const page = Math.abs(dx) < 1 && Math.abs(dy) < 1;
  if (!page) return Buffer.from([28, 25, 22, 255]);
  const ink = x > size * 0.22 && x < size * 0.78 && (Math.abs(y - size * 0.38) < size * 0.03 || Math.abs(y - size * 0.5) < size * 0.02 || Math.abs(y - size * 0.62) < size * 0.02);
  return ink ? Buffer.from([43, 36, 22, 255]) : Buffer.from([244, 236, 216, 255]);
}

function ico(pngBuffer, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = size >= 256 ? 0 : size;
  header[7] = size >= 256 ? 0 : size;
  header[9] = 32;
  header.writeUInt32LE(pngBuffer.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, pngBuffer]);
}

mkdirSync("src-tauri/icons", { recursive: true });
const small = png(32, pixel);
const large = png(128, pixel);
writeFileSync("src-tauri/icons/32x32.png", small);
writeFileSync("src-tauri/icons/128x128.png", large);
writeFileSync("src-tauri/icons/icon.ico", ico(large, 128));
// The desktop releases: electron-builder makes the Windows and Mac icons from this one.
mkdirSync("build", { recursive: true });
writeFileSync("build/icon.png", png(1024, pixel));
console.log("icons written");
