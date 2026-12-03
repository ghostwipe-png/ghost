import type { KVNamespace } from "@cloudflare/workers-types";
import { constantTimeEqual, randomBytesBase64Url, sha256Hex } from "../lib/crypto";

export interface PasskeyChallengeRecord {
  challenge: string;
  userId?: string;
  kind: "registration" | "authentication";
  createdAt: number;
}

export interface StoredPasskey {
  id: string;
  userId: string;
  credentialIdB64Url: string;
  publicKeySpkiB64Url: string;
  signCount: number;
  deviceLabel?: string | null;
}

export interface ClientDataJson {
  type: "webauthn.create" | "webauthn.get";
  challenge: string;
  origin: string;
  crossOrigin?: boolean;
}

function decodeBase64UrlToBytes(b64url: string): Uint8Array {
  const padded =
    b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function createPasskeyChallenge(
  kv: KVNamespace | undefined,
  opts: {
    kind: "registration" | "authentication";
    userId?: string;
  }
): Promise<{ challengeId: string; challenge: string }> {
  const challengeId = randomBytesBase64Url(16);
  const challenge = randomBytesBase64Url(32);

  if (kv) {
    const record: PasskeyChallengeRecord = {
      challenge,
      userId: opts.userId,
      kind: opts.kind,
      createdAt: Date.now()
    };
    await kv.put(`webauthn:ch:${challengeId}`, JSON.stringify(record), {
      expirationTtl: 120
    });
  }

  return { challengeId, challenge };
}

export async function consumePasskeyChallenge(
  kv: KVNamespace | undefined,
  challengeId: string,
  expectedKind: "registration" | "authentication"
): Promise<PasskeyChallengeRecord | null> {
  if (!kv || !challengeId) return null;
  const key = `webauthn:ch:${challengeId}`;
  const raw = await kv.get(key);
  if (!raw) return null;
  await kv.delete(key);

  try {
    const parsed = JSON.parse(raw) as PasskeyChallengeRecord;
    if (parsed.kind !== expectedKind) return null;
    if (Date.now() - parsed.createdAt > 120_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseAndValidateClientData(opts: {
  clientDataJsonB64Url: string;
  expectedType: "webauthn.create" | "webauthn.get";
  expectedChallenge: string;
  expectedOrigin: string;
}): { ok: true; clientData: ClientDataJson } | { ok: false; reason: string } {
  try {
    const decoded = new TextDecoder().decode(decodeBase64UrlToBytes(opts.clientDataJsonB64Url));
    const data = JSON.parse(decoded) as ClientDataJson;

    if (data.type !== opts.expectedType) {
      return { ok: false, reason: "Invalid WebAuthn ceremony type" };
    }
    if (!constantTimeEqual(data.challenge, opts.expectedChallenge)) {
      return { ok: false, reason: "Challenge mismatch" };
    }
    if (data.origin !== opts.expectedOrigin) {
      return { ok: false, reason: "Origin mismatch" };
    }
    if (data.crossOrigin) {
      return { ok: false, reason: "Cross-origin WebAuthn not allowed" };
    }
    return { ok: true, clientData: data };
  } catch {
    return { ok: false, reason: "Malformed clientDataJSON" };
  }
}

export async function verifyPasskeyAssertionSignature(opts: {
  publicKeySpkiB64Url: string;
  authenticatorDataB64Url: string;
  clientDataJsonB64Url: string;
  signatureB64Url: string;
}): Promise<boolean> {
  try {
    const spkiBytes = decodeBase64UrlToBytes(opts.publicKeySpkiB64Url);
    const authDataBytes = decodeBase64UrlToBytes(opts.authenticatorDataB64Url);
    const clientDataBytes = decodeBase64UrlToBytes(opts.clientDataJsonB64Url);
    const sigBytes = decodeBase64UrlToBytes(opts.signatureB64Url);

    const clientDataHashHex = await sha256Hex(new TextDecoder().decode(clientDataBytes));
    const clientDataHashBytes = new Uint8Array(
      (clientDataHashHex.match(/.{1,2}/g) ?? []).map((hex) => parseInt(hex, 16))
    );

    const signedPayload = new Uint8Array(authDataBytes.length + clientDataHashBytes.length);
    signedPayload.set(authDataBytes, 0);
    signedPayload.set(clientDataHashBytes, authDataBytes.length);

    // Import ECDSA P-256 SPKI public key (standard for Android/iOS/Windows passkeys)
    const key = await crypto.subtle.importKey(
      "spki",
      spkiBytes as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );

    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      sigBytes as BufferSource,
      signedPayload as BufferSource
    );
  } catch {
    return false;
  }
}
