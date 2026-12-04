import { Hono } from "hono";
import type { Env, WebhookQueueMessage } from "../../../env.d";
import { queryMany, queryOne } from "../../../db/client";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";

interface WebhookOwnerRow {
  id: string;
  user_id: string;
  url: string;
  secret_hash: string;
  events_json: string;
  active: number;
}

interface DeliveryRow {
  id: string;
  webhook_id: string;
  event_type: string;
  payload_json: string;
  attempt: number;
  response_status: number | null;
  delivered_at: string | null;
  dead_lettered_at: string | null;
  created_at: string;
}

export const webhookDeliveriesRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

webhookDeliveriesRoutes.get("/:webhookId/deliveries", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const webhookId = c.req.param("webhookId");
  const onlyDeadLetter = c.req.query("dead_letter") === "true";
  const limitRaw = Number(c.req.query("limit") ?? "25");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 25;

  const hook = await queryOne<WebhookOwnerRow>(
    c.env.DB,
    `SELECT id, user_id, url, secret_hash, events_json, active
     FROM webhooks
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
    [webhookId, auth.user.id]
  );
  if (!hook) throw notFound("Webhook not found");

  const sql = onlyDeadLetter
    ? `SELECT id, webhook_id, event_type, payload_json, attempt, response_status, delivered_at, dead_lettered_at, created_at
       FROM webhook_deliveries
       WHERE webhook_id = ? AND dead_lettered_at IS NOT NULL
       ORDER BY created_at DESC
       LIMIT ?`
    : `SELECT id, webhook_id, event_type, payload_json, attempt, response_status, delivered_at, dead_lettered_at, created_at
       FROM webhook_deliveries
       WHERE webhook_id = ?
       ORDER BY created_at DESC
       LIMIT ?`;

  const deliveries = await queryMany<DeliveryRow>(c.env.DB, sql, [webhookId, limit]);
  return c.json({ webhook_id: webhookId, deliveries });
});

webhookDeliveriesRoutes.post(
  "/:webhookId/deliveries/:deliveryId/replay",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const webhookId = c.req.param("webhookId");
    const deliveryId = c.req.param("deliveryId");

    const hook = await queryOne<WebhookOwnerRow>(
      c.env.DB,
      `SELECT id, user_id, url, secret_hash, events_json, active
       FROM webhooks
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [webhookId, auth.user.id]
    );
    if (!hook) throw notFound("Webhook not found");

    if (!hook.active) {
      throw badRequest("Webhook is currently inactive");
    }

    const delivery = await queryOne<DeliveryRow>(
      c.env.DB,
      `SELECT id, webhook_id, event_type, payload_json, attempt, response_status, delivered_at, dead_lettered_at, created_at
       FROM webhook_deliveries
       WHERE id = ? AND webhook_id = ?
       LIMIT 1`,
      [deliveryId, webhookId]
    );
    if (!delivery) throw notFound("Webhook delivery record not found");

    const nextDeliveryId = randomUuid();
    const message: WebhookQueueMessage = {
      deliveryId: nextDeliveryId,
      webhookId: hook.id,
      url: hook.url,
      secretHash: hook.secret_hash,
      eventType: delivery.event_type as WebhookQueueMessage["eventType"],
      payloadJson: delivery.payload_json,
      attempt: 1
    };

    await c.env.WEBHOOK_QUEUE.send(message);

    return c.json(
      {
        replayed: true,
        source_delivery_id: delivery.id,
        new_delivery_id: nextDeliveryId,
        webhook_id: hook.id
      },
      202
    );
  }
);
