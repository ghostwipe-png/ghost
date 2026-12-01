import { badRequest } from "../lib/errors";

export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function assertValidImageBytes(
  bytes: Uint8Array,
  maxBytes: number
): "image/png" | "image/jpeg" | "image/webp" {
  if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
    throw badRequest(`Image size must be between 1 byte and ${maxBytes} bytes`);
  }
  const mime = detectImageMimeFromMagicBytes(bytes);
  if (!mime) {
    throw badRequest("Unsupported or invalid image signature (PNG, JPEG, or WebP only)");
  }
  return mime;
}

export async function processUploadImage(
  bytes: Uint8Array,
  mime: "image/png" | "image/jpeg" | "image/webp"
): Promise<{ body: Uint8Array; contentType: string; extension: string }> {
  // v1 safe pass-through with validated signature; hook point for WASM thumbnailer when bundled.
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return { body: bytes, contentType: mime, extension: ext };
}
