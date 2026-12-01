import type { D1Database } from "@cloudflare/workers-types";
import type { ApiKeyRecord, ApiKeyScope, PublicUser, UserRecord } from "../../types/models";
import { executeStmt, queryMany, queryOne } from "../client";
import { toPublicUser } from "./users";

export async function insertApiKey(
  db: D1Database,
  input: {
    id: string;
    userId: string;
    name: string;
    keyHash: string;
    scopes: ApiKeyScope[];
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO api_keys (id, user_id, name, key_hash, scopes_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.userId, input.name, input.keyHash, JSON.stringify(input.scopes), input.now]
  );
}

export async function listApiKeysForUser(
  db: D1Database,
  userId: string
): Promise<Omit<ApiKeyRecord, "key_hash">[]> {
  return queryMany<Omit<ApiKeyRecord, "key_hash">>(
    db,
    `SELECT id, user_id, name, scopes_json, last_used_at, revoked_at, created_at
     FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`,
    [userId]
  );
}

export async function revokeApiKey(
  db: D1Database,
  keyId: string,
  userId: string,
  now: string
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
    [now, keyId, userId]
  );
}

export async function findActiveApiKeyWithUser(
  db: D1Database,
  keyHash: string
): Promise<{
  apiKey: ApiKeyRecord;
  user: PublicUser & { email_verified_at: string | null };
} | null> {
  const row = await queryOne<ApiKeyRecord & UserRecord>(
    db,
    `SELECT k.*, u.username, u.email, u.email_verified_at, u.display_name, u.bio,
            u.avatar_url, u.website, u.location, u.role, u.reputation, u.created_at AS user_created_at,
            u.deleted_at, u.suspended_until, u.banned_at
     FROM api_keys k
     JOIN users u ON u.id = k.user_id
     WHERE k.key_hash = ?
       AND k.revoked_at IS NULL
       AND u.deleted_at IS NULL
       AND u.banned_at IS NULL`,
    [keyHash]
  );
  if (!row) return null;

  return {
    apiKey: {
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      key_hash: row.key_hash,
      scopes_json: row.scopes_json,
      last_used_at: row.last_used_at,
      revoked_at: row.revoked_at,
      created_at: row.created_at
    },
    user: {
      ...toPublicUser(row),
      email_verified_at: row.email_verified_at
    }
  };
}

export async function touchApiKeyLastUsed(
  db: D1Database,
  keyId: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE api_keys SET last_used_at = ? WHERE id = ?", [now, keyId]);
}
