import type { D1Database } from "@cloudflare/workers-types";
import { SESSION_TTL_DEFAULT_SEC, SESSION_TTL_REMEMBER_SEC } from "../config/constants";
import { findActiveSessionWithUser, insertSession, revokeSession } from "../db/queries/sessions";
import { randomBytesBase64Url, sha256Hex } from "../lib/crypto";
import { addSecondsIso, nowIso } from "../lib/time";
import type { PublicUser } from "../types/models";

export async function createSession(
  db: D1Database,
  input: {
    userId: string;
    ipHash: string;
    userAgent: string;
    rememberMe?: boolean;
  }
): Promise<{ sessionId: string; expiresAt: string }> {
  const rawToken = randomBytesBase64Url(32);
  const sessionId = await sha256Hex(rawToken);
  const createdAt = nowIso();
  const ttl = input.rememberMe ? SESSION_TTL_REMEMBER_SEC : SESSION_TTL_DEFAULT_SEC;
  const expiresAt = addSecondsIso(ttl);

  await insertSession(db, {
    id: sessionId,
    userId: input.userId,
    ipHash: input.ipHash,
    userAgent: input.userAgent.slice(0, 300),
    createdAt,
    expiresAt
  });

  return { sessionId, expiresAt };
}

export async function validateSession(
  db: D1Database,
  sessionId: string
): Promise<{ sessionId: string; user: PublicUser & { email_verified_at: string | null } } | null> {
  if (!sessionId || sessionId.length < 16) return null;
  const found = await findActiveSessionWithUser(db, sessionId, nowIso());
  if (!found) return null;
  return { sessionId: found.session.id, user: found.user };
}

export async function destroySession(db: D1Database, sessionId: string): Promise<void> {
  await revokeSession(db, sessionId, nowIso());
}
