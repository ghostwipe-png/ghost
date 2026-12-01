import type { D1Database } from "@cloudflare/workers-types";
import type { PublicUser, SessionRecord, UserRecord } from "../../types/models";
import { executeStmt, queryOne } from "../client";
import { toPublicUser } from "./users";

export async function insertSession(
  db: D1Database,
  input: {
    id: string;
    userId: string;
    ipHash: string;
    userAgent: string;
    createdAt: string;
    expiresAt: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO sessions (id, user_id, ip_hash, user_agent, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.userId, input.ipHash, input.userAgent, input.createdAt, input.expiresAt]
  );
}

export async function findActiveSessionWithUser(
  db: D1Database,
  sessionId: string,
  nowIso: string
): Promise<{
  session: SessionRecord;
  user: PublicUser & { email_verified_at: string | null };
} | null> {
  const row = await queryOne<SessionRecord & UserRecord & { user_created_at: string }>(
    db,
    `SELECT s.*, u.id AS user_record_id, u.username, u.email, u.email_verified_at,
            u.display_name, u.bio, u.avatar_url, u.website, u.location, u.role,
            u.reputation, u.created_at AS user_created_at, u.deleted_at,
            u.suspended_until, u.banned_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > ?
       AND u.deleted_at IS NULL
       AND u.banned_at IS NULL`,
    [sessionId, nowIso]
  );
  if (!row) return null;

  const userRecord: UserRecord = {
    ...row,
    id: row.user_id,
    created_at: row.user_created_at ?? row.created_at
  };

  return {
    session: {
      id: row.id,
      user_id: row.user_id,
      ip_hash: row.ip_hash,
      user_agent: row.user_agent,
      created_at: row.created_at,
      expires_at: row.expires_at,
      revoked_at: row.revoked_at
    },
    user: {
      ...toPublicUser(userRecord),
      email_verified_at: row.email_verified_at
    }
  };
}

export async function revokeSession(
  db: D1Database,
  sessionId: string,
  nowIso: string
): Promise<void> {
  await executeStmt(db, "UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", [
    nowIso,
    sessionId
  ]);
}

export async function revokeAllUserSessions(
  db: D1Database,
  userId: string,
  nowIso: string
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
    [nowIso, userId]
  );
}
