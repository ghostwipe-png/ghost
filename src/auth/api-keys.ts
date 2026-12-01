import type { D1Database } from "@cloudflare/workers-types";
import {
  findActiveApiKeyWithUser,
  insertApiKey,
  touchApiKeyLastUsed
} from "../db/queries/api-keys";
import { randomBytesBase64Url, randomUuid, sha256Hex } from "../lib/crypto";
import { nowIso } from "../lib/time";
import type { ApiKeyScope, PublicUser } from "../types/models";

const KEY_PREFIX = "ghost_pat_";

export async function generateApiKey(
  db: D1Database,
  input: { userId: string; name: string; scopes: ApiKeyScope[] }
): Promise<{ id: string; plaintextKey: string; createdAt: string }> {
  const secretPart = randomBytesBase64Url(32);
  const plaintextKey = `${KEY_PREFIX}${secretPart}`;
  const keyHash = await sha256Hex(plaintextKey);
  const id = randomUuid();
  const createdAt = nowIso();

  await insertApiKey(db, {
    id,
    userId: input.userId,
    name: input.name,
    keyHash,
    scopes: input.scopes,
    now: createdAt
  });

  return { id, plaintextKey, createdAt };
}

export async function verifyApiKey(
  db: D1Database,
  plaintextKey: string
): Promise<{
  user: PublicUser & { email_verified_at: string | null };
  scopes: ApiKeyScope[];
} | null> {
  if (!plaintextKey.startsWith(KEY_PREFIX)) return null;
  const keyHash = await sha256Hex(plaintextKey);
  const found = await findActiveApiKeyWithUser(db, keyHash);
  if (!found) return null;

  await touchApiKeyLastUsed(db, found.apiKey.id, nowIso());

  let scopes: ApiKeyScope[] = ["projects:read"];
  try {
    const parsed = JSON.parse(found.apiKey.scopes_json) as unknown;
    if (Array.isArray(parsed)) {
      scopes = parsed.filter(
        (s): s is ApiKeyScope =>
          s === "projects:read" || s === "projects:write" || s === "profile:read"
      );
    }
  } catch {
    // fallback to default read scope
  }

  return { user: found.user, scopes };
}
