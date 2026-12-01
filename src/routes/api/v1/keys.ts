import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { generateApiKey } from "../../../auth/api-keys";
import { listApiKeysForUser, revokeApiKey } from "../../../db/queries/api-keys";
import { badRequest } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { createApiKeySchema } from "../../../lib/validators";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import type { ApiKeyScope } from "../../../types/models";

const DEFAULT_SCOPES: ApiKeyScope[] = ["projects:read", "profile:read"];

export const keysRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

keysRoutes.get("/", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const items = await listApiKeysForUser(c.env.DB, auth.user.id);
  return c.json({ items });
});

keysRoutes.post("/", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = createApiKeySchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid API key payload", parsed.error.flatten());
  }

  const scopes: ApiKeyScope[] =
    parsed.data.scopes && parsed.data.scopes.length > 0
      ? (parsed.data.scopes as ApiKeyScope[])
      : DEFAULT_SCOPES;

  const created = await generateApiKey(c.env.DB, {
    userId: auth.user.id,
    name: parsed.data.name,
    scopes
  });

  return c.json(
    {
      id: created.id,
      name: parsed.data.name,
      scopes,
      api_key: created.plaintextKey,
      key: created.plaintextKey,
      created_at: created.createdAt
    },
    201
  );
});

keysRoutes.delete("/:id", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const keyId = c.req.param("id");
  await revokeApiKey(c.env.DB, keyId, auth.user.id, nowIso());
  return c.json({ revoked: true });
});
