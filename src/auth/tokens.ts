import type { D1Database } from "@cloudflare/workers-types";
import { EMAIL_VERIFY_TTL_SEC, PASSWORD_RESET_TTL_SEC } from "../config/constants";
import { executeStmt, queryOne } from "../db/client";
import { randomBytesBase64Url, randomUuid, sha256Hex } from "../lib/crypto";
import { addSecondsIso, nowIso } from "../lib/time";

export interface EmailTokenRow {
  id: string;
  user_id: string;
  type: "verify" | "reset";
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export async function issueEmailToken(
  db: D1Database,
  input: { userId: string; type: "verify" | "reset" }
): Promise<{ rawToken: string; expiresAt: string }> {
  const rawToken = randomBytesBase64Url(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = nowIso();
  const ttl = input.type === "reset" ? PASSWORD_RESET_TTL_SEC : EMAIL_VERIFY_TTL_SEC;
  const expiresAt = addSecondsIso(ttl);

  await executeStmt(
    db,
    `INSERT INTO email_tokens (id, user_id, type, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [randomUuid(), input.userId, input.type, tokenHash, expiresAt, now]
  );

  return { rawToken, expiresAt };
}

export async function consumeEmailToken(
  db: D1Database,
  rawToken: string,
  expectedType: "verify" | "reset"
): Promise<{ userId: string } | null> {
  const tokenHash = await sha256Hex(rawToken);
  const now = nowIso();
  const row = await queryOne<EmailTokenRow>(
    db,
    `SELECT * FROM email_tokens
     WHERE token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > ?`,
    [tokenHash, expectedType, now]
  );
  if (!row) return null;

  await executeStmt(db, "UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL", [
    now,
    row.id
  ]);
  return { userId: row.user_id };
}
