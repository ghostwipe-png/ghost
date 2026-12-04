import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { queryOne } from "../../../db/client";
import { recordWebhookDelivery } from "../../../db/queries/webhooks";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";

interface WebhookTestRow {
  id: string;
  user_id: string;
  url: string;
  secret_hash: string;
  events_json: string;
  active: number;
  created_at: string;
}

export const webhookTestRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

webhookTestRoutes.post(
  "/:webhookId/test",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const webhookId = c.req.param("webhookId");

    const hook = await queryOne<WebhookTestRow>(
      c.env.DB,
      `SELECT id, user_id, url, secret_hash, events_json, active, created_at
       FROM webhooks
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [webhookId, auth.user.id]
    );

    if (!hook) {
      throw notFound("Webhook not found");
    }

    if (!hook.active) {
      throw badRequest("Webhook is currently inactive");
    }

    const flags = getFeatureFlags(c.env);
    const now = nowIso();
    const deliveryId = randomUuid();
    const testPayload = {
      event: "webhook.test",
      webhook_id: hook.id,
      triggered_by: auth.user.id,
      sent_at: now,
      message: "Test delivery from Ghost"
    };

    if (flags.webhooks && c.env.WEBHOOK_QUEUE) {
      await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
        ownerUserId: auth.user.id,
        eventType: "project.updated",
        payload: testPayload
      });

      return c.json(
        {
          queued: true,
          webhook_id: hook.id,
          url: hook.url,
          sent_at: now
        },
        202
      );
    }

    await recordWebhookDelivery(c.env.DB, {
      id: deliveryId,
      webhookId: hook.id,
      eventType: "webhook.test",
      payloadJson: JSON.stringify(testPayload),
      attempt: 1,
      responseStatus: null,
      deliveredAt: null,
      deadLetteredAt: null,
      now
    });

    return c.json(
      {
        queued: false,
        delivery_id: deliveryId,
        webhook_id: hook.id,
        url: hook.url,
        sent_at: now
      },
      202
    );
  }
);
