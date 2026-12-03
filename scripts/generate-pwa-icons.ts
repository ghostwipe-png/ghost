// Self-contained PNG icon generator using standard typed arrays (no @types/node required)

declare const process: {
  cwd(): string;
};

interface FsLike {
  mkdirSync(dirPath: string, options?: { recursive?: boolean }): void;
  writeFileSync(filePath: string, data: Uint8Array): void;
}

function getFs(): FsLike {
  const req = (globalThis as { require?: (id: string) => FsLike }).require;
  if (typeof req === "function") {
    return req("node:fs");
  }
  throw new Error("Filesystem module unavailable in this runtime");
}

function resolvePublicIconsDir(): string {
  const cwd =
    typeof process !== "undefined" && typeof process.cwd === "function" ? process.cwd() : ".";
  const normalized = cwd.replace(/\\/g, "/").replace(/\/+$/, "");
  return `${normalized}/public/icons`;
}

function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function writeUint16LE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

// Encodes raw bytes as a valid RFC 1950 zlib stream using uncompressed DEFLATE blocks (max 65535 bytes/block)
function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
  const blocks: Uint8Array[] = [];

  for (let i = 0; i < blockCount; i++) {
    const start = i * maxBlock;
    const end = Math.min(start + maxBlock, raw.length);
    const slice = raw.subarray(start, end);
    const isFinal = i === blockCount - 1;
    const header = new Uint8Array(5);
    header[0] = isFinal ? 0x01 : 0x00; // BFINAL + BTYPE=00 (no compression)
    writeUint16LE(header, 1, slice.length);
    writeUint16LE(header, 3, ~slice.length & 0xffff);
    blocks.push(header, slice);
  }

  // Zlib header (CMF=0x78, FLG=0x01) + stored blocks + Adler-32 checksum
  const cmfFlg = new Uint8Array([0x78, 0x01]);
  const adler = new Uint8Array(4);
  writeUint32BE(adler, 0, adler32(raw));

  return concatBytes(cmfFlg, ...blocks, adler);
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const encoder = new TextEncoder();
  const typeBuf = encoder.encode(type);
  const out = new Uint8Array(12 + data.length);
  writeUint32BE(out, 0, data.length);
  out.set(typeBuf, 4);
  out.set(data, 8);

  const crcInput = new Uint8Array(4 + data.length);
  crcInput.set(typeBuf, 0);
  crcInput.set(data, 4);
  writeUint32BE(out, 8 + data.length, crc32(crcInput));
  return out;
}

function createGhostIconPng(size: number, maskable: boolean): Uint8Array {
  const stride = 1 + size * 4;
  const raw = new Uint8Array(size * stride);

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

      // Dark slate badge disc (#0f172a) with emerald ring (#10b981)
      if (dist <= outerR) {
        if (dist >= outerR - size * 0.025) {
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

  const ihdr = new Uint8Array(13);
  writeUint32BE(ihdr, 0, size);
  writeUint32BE(ihdr, 4, size);
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlibStore(raw);

  return concatBytes(
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", new Uint8Array(0))
  );
}

const fs = getFs();
const iconsDir = resolvePublicIconsDir();
fs.mkdirSync(iconsDir, { recursive: true });

fs.writeFileSync(`${iconsDir}/icon-192.png`, createGhostIconPng(192, false));
fs.writeFileSync(`${iconsDir}/icon-512.png`, createGhostIconPng(512, false));
fs.writeFileSync(`${iconsDir}/icon-512-maskable.png`, createGhostIconPng(512, true));

console.log("Generated PWA icons in public/icons/");
