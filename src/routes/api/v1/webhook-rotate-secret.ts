import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { executeStmt, queryOne } from "../../../db/client";
import { badRequest, notFound } from "../../../lib/errors";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";

interface WebhookSecretRow {
  id: string;
  user_id: string;
  url: string;
  secret_hash: string;
  events_json: string;
  active: number;
}

function generateWebhookSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `whsec_${hex}`;
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const webhookRotateSecretRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

webhookRotateSecretRoutes.post(
  "/:webhookId/rotate-secret",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const webhookId = c.req.param("webhookId");

    const hook = await queryOne<WebhookSecretRow>(
      c.env.DB,
      `SELECT id, user_id, url, secret_hash, events_json, active
       FROM webhooks
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [webhookId, auth.user.id]
    );

    if (!hook) {
      throw notFound("Webhook not found");
    }

    if (!hook.active) {
      throw badRequest("Cannot rotate secret for an inactive webhook");
    }

    const newSecret = generateWebhookSecret();
    const newSecretHash = await sha256Hex(newSecret);
    const rotatedAt = new Date().toISOString();

    await executeStmt(
      c.env.DB,
      `UPDATE webhooks
       SET secret_hash = ?
       WHERE id = ? AND user_id = ?`,
      [newSecretHash, hook.id, auth.user.id]
    );

    return c.json(
      {
        rotated: true,
        webhook_id: hook.id,
        url: hook.url,
        secret: newSecret,
        rotated_at: rotatedAt,
        warning: "Store this signing secret securely; it will not be shown again."
      },
      200
    );
  }
);
