import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../../../env.d";
import { MAX_WEBHOOKS_PER_USER } from "../../../config/constants";
import { getFeatureFlags } from "../../../config/feature-flags";
import { insertWebhook, listWebhooksByUser } from "../../../db/queries/webhooks";
import { randomBytesBase64Url, randomUuid, sha256Hex } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { isSsrfSafeTarget } from "../../../lib/url";
import { requireAuth, type AuthContext } from "../../../middleware/auth";

const createWebhookSchema = z.object({
  url: z.string().url().max(500),
  events: z
    .array(
      z.enum([
        "project.published",
        "project.updated",
        "review.created",
        "comment.created",
        "donation.clicked",
        "follow.created"
      ])
    )
    .min(1)
});

export const webhooksRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

webhooksRoutes.get("/", requireAuth, async (c) => {
  if (!getFeatureFlags(c.env).webhooks) throw notFound("Webhooks disabled");
  const auth = c.get("auth")!;
  const items = await listWebhooksByUser(c.env.DB, auth.user.id);
  return c.json({ items });
});

webhooksRoutes.post("/", requireAuth, async (c) => {
  if (!getFeatureFlags(c.env).webhooks) throw notFound("Webhooks disabled");
  const auth = c.get("auth")!;
  const existing = await listWebhooksByUser(c.env.DB, auth.user.id);
  if (existing.length >= MAX_WEBHOOKS_PER_USER) {
    throw badRequest(`Maximum ${MAX_WEBHOOKS_PER_USER} webhooks allowed per user`);
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = createWebhookSchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Invalid webhook config", parsed.error.flatten());

  const ssrf = isSsrfSafeTarget(parsed.data.url);
  if (!ssrf.ok) throw badRequest(`Webhook URL blocked: ${ssrf.reason ?? "unsafe URL"}`);

  const id = randomUuid();
  const plaintextSecret = `whsec_${randomBytesBase64Url(24)}`;
  const secretHash = await sha256Hex(plaintextSecret);

  await insertWebhook(c.env.DB, {
    id,
    userId: auth.user.id,
    url: parsed.data.url,
    secretHash,
    events: parsed.data.events,
    now: nowIso()
  });

  return c.json({ id, signing_secret: plaintextSecret }, 201);
});
