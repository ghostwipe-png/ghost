import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createGhostIconPng(size: number, maskable: boolean): Buffer {
  // RGBA raw scanlines (1 filter byte + size * 4 bytes per row)
  const stride = 1 + size * 4;
  const raw = Buffer.alloc(size * stride);

  const cx = size / 2;
  const cy = size / 2;
  const outerR = maskable ? size * 0.48 : size * 0.42;
  const innerR = maskable ? size * 0.22 : size * 0.19;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // Filter type 0 (None)

    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Default background: #020617 (slate-950)
      let r = 2;
      let g = 6;
      let b = 23;
      const a = 255;

      // Dark slate badge disc: #0f172a (slate-900) with subtle emerald ring
      if (dist <= outerR) {
        if (dist >= outerR - size * 0.025) {
          // Emerald accent ring (#10b981)
          r = 16;
          g = 185;
          b = 129;
        } else {
          r = 15;
          g = 23;
          b = 42;
        }
      }

      // Center emerald core (#34d399)
      if (dist <= innerR) {
        r = 52;
        g = 211;
        b = 153;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

const iconsDir = path.resolve("public", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

fs.writeFileSync(path.join(iconsDir, "icon-192.png"), createGhostIconPng(192, false));
fs.writeFileSync(path.join(iconsDir, "icon-512.png"), createGhostIconPng(512, false));
fs.writeFileSync(path.join(iconsDir, "icon-512-maskable.png"), createGhostIconPng(512, true));

console.log("Generated PWA icons in public/icons/");
