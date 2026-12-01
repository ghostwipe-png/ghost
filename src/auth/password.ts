import { constantTimeEqual, randomBytesBase64Url } from "../lib/crypto";

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;

export async function hashPassword(password: string): Promise<string> {
  const saltBuf = new ArrayBuffer(SALT_BYTES);
  const saltBytes = new Uint8Array(saltBuf);
  crypto.getRandomValues(saltBytes);
  const saltB64 = btoa(String.fromCharCode(...saltBytes));

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS
    },
    keyMaterial,
    256
  );
  const hashB64 = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;

  const iterations = Number(parts[1]);
  const saltB64 = parts[2];
  const expectedHashB64 = parts[3];
  if (
    !Number.isFinite(iterations) ||
    iterations < 1 ||
    iterations > 100_000 ||
    !saltB64 ||
    !expectedHashB64
  ) {
    return false;
  }

  let saltBytes: Uint8Array<ArrayBuffer>;
  try {
    const bin = atob(saltB64);
    const saltBuf = new ArrayBuffer(bin.length);
    saltBytes = new Uint8Array(saltBuf);
    for (let i = 0; i < bin.length; i++) {
      saltBytes[i] = bin.charCodeAt(i);
    }
  } catch {
    return false;
  }

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations
    },
    keyMaterial,
    256
  );
  const actualHashB64 = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return constantTimeEqual(actualHashB64, expectedHashB64);
}

export function generateOpaqueToken(): string {
  return randomBytesBase64Url(32);
}
