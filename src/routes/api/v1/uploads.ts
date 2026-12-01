import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../../../env.d";
import { badRequest } from "../../../lib/errors";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { confirmUpload, createSignedUpload, putDirectUploadBytes } from "../../../services/storage";

const signSchema = z.object({
  kind: z.enum(["avatar", "cover", "gallery"])
});

const confirmSchema = z.object({
  upload_id: z.string().uuid()
});

export const uploadsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

uploadsRoutes.post("/sign", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = signSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid upload kind", parsed.error.flatten());
  }

  const signed = await createSignedUpload(c.env.KV, {
    userId: auth.user.id,
    kind: parsed.data.kind,
    appUrl: c.env.APP_URL
  });
  return c.json(signed, 201);
});

uploadsRoutes.put("/direct/:token", async (c) => {
  const token = c.req.param("token");
  const buf = await c.req.arrayBuffer();
  const stored = await putDirectUploadBytes(c.env.MEDIA_BUCKET, c.env.KV, token, buf);
  return c.json(stored);
});

uploadsRoutes.post("/confirm", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = confirmSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid confirm payload", parsed.error.flatten());
  }

  const confirmed = await confirmUpload(c.env.KV, {
    uploadId: parsed.data.upload_id,
    userId: auth.user.id
  });
  return c.json(confirmed);
});
