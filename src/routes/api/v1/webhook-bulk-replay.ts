import { Hono } from "hono";
import type { Env, WebhookQueueMessage } from "../../../env.d";
import { queryMany, queryOne } from "../../../db/client";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";

interface WebhookBulkRow {
  id: string;
  user_id: string;
  url: string;
  secret_hash: string;
  events_json: string;
  active: number;
}

interface FailedDeliveryRow {
  id: string;
  webhook_id: string;
  event_type: string;
  payload_json: string;
  attempt: number;
  response_status: number | null;
  delivered_at: string | null;
  dead_lettered_at: string | null;
}

export const webhookBulkReplayRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

webhookBulkReplayRoutes.post(
  "/:webhookId/deliveries/replay-failed",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const webhookId = c.req.param("webhookId");

    const hook = await queryOne<WebhookBulkRow>(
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
      throw badRequest("Webhook is currently inactive");
    }

    const body = (await c.req.json().catch(() => null)) as { limit?: number } | null;
    const limitRaw = typeof body?.limit === "number" ? body.limit : 10;
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 25) : 10;

    const failedDeliveries = await queryMany<FailedDeliveryRow>(
      c.env.DB,
      `SELECT id, webhook_id, event_type, payload_json, attempt, response_status, delivered_at, dead_lettered_at
       FROM webhook_deliveries
       WHERE webhook_id = ?
         AND delivered_at IS NULL
         AND (dead_lettered_at IS NOT NULL OR response_status IS NULL OR response_status >= 400)
       ORDER BY created_at DESC
       LIMIT ?`,
      [webhookId, limit]
    );

    const replayed: Array<{ source_delivery_id: string; new_delivery_id: string }> = [];

    for (const item of failedDeliveries) {
      const nextDeliveryId = randomUuid();
      const message: WebhookQueueMessage = {
        deliveryId: nextDeliveryId,
        webhookId: hook.id,
        url: hook.url,
        secretHash: hook.secret_hash,
        eventType: item.event_type as WebhookQueueMessage["eventType"],
        payloadJson: item.payload_json,
        attempt: 1
      };

      await c.env.WEBHOOK_QUEUE.send(message);
      replayed.push({
        source_delivery_id: item.id,
        new_delivery_id: nextDeliveryId
      });
    }

    return c.json(
      {
        webhook_id: hook.id,
        replayed_count: replayed.length,
        replayed
      },
      202
    );
  }
);
