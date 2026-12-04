import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { generateApiKey } from "../../../auth/api-keys";
import { prep, queryOne } from "../../../db/client";
import { runBatch } from "../../../db/transactions";
import { badRequest, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import type { ApiKeyRecord, ApiKeyScope } from "../../../types/models";

const DEFAULT_SCOPES: ApiKeyScope[] = ["projects:read", "profile:read"];

export const keysRotateRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

keysRotateRoutes.post("/:id/rotate", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const keyId = c.req.param("id");
  const now = nowIso();

  const existing = await queryOne<ApiKeyRecord>(
    c.env.DB,
    `SELECT id, user_id, name, key_hash, scopes_json, last_used_at, revoked_at, created_at
     FROM api_keys
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
    [keyId, auth.user.id]
  );

  if (!existing) {
    throw notFound("API key not found");
  }

  if (existing.revoked_at) {
    throw badRequest("Cannot rotate an already revoked API key");
  }

  let scopes: ApiKeyScope[] = DEFAULT_SCOPES;
  try {
    const parsed = JSON.parse(existing.scopes_json) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      scopes = parsed.filter((s): s is ApiKeyScope => typeof s === "string");
    }
  } catch {
    scopes = DEFAULT_SCOPES;
  }

  const created = await generateApiKey(c.env.DB, {
    userId: auth.user.id,
    name: existing.name,
    scopes
  });

  await runBatch(c.env.DB, [
    prep(
      c.env.DB,
      `UPDATE api_keys
       SET revoked_at = ?
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      [now, existing.id, auth.user.id]
    )
  ]);

  return c.json(
    {
      rotated_from_id: existing.id,
      id: created.id,
      name: existing.name,
      scopes,
      api_key: created.plaintextKey,
      key: created.plaintextKey,
      created_at: created.createdAt
    },
    201
  );
});
