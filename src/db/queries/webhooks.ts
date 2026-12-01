import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryMany } from "../client";

export interface WebhookRow {
  id: string;
  user_id: string;
  url: string;
  secret_hash: string;
  events_json: string;
  active: number;
  created_at: string;
}

export async function listActiveWebhooksForEvent(
  db: D1Database,
  userId: string,
  eventType: string
): Promise<WebhookRow[]> {
  const rows = await queryMany<WebhookRow>(
    db,
    "SELECT * FROM webhooks WHERE user_id = ? AND active = 1",
    [userId]
  );
  return rows.filter((r) => {
    try {
      const evs = JSON.parse(r.events_json) as string[];
      return Array.isArray(evs) && evs.includes(eventType);
    } catch {
      return false;
    }
  });
}

export async function listWebhooksByUser(db: D1Database, userId: string): Promise<WebhookRow[]> {
  return queryMany<WebhookRow>(
    db,
    "SELECT id, user_id, url, events_json, active, created_at FROM webhooks WHERE user_id = ? ORDER BY created_at DESC",
    [userId]
  );
}

export async function insertWebhook(
  db: D1Database,
  input: {
    id: string;
    userId: string;
    url: string;
    secretHash: string;
    events: string[];
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO webhooks (id, user_id, url, secret_hash, events_json, active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [input.id, input.userId, input.url, input.secretHash, JSON.stringify(input.events), input.now]
  );
}

export async function recordWebhookDelivery(
  db: D1Database,
  input: {
    id: string;
    webhookId: string;
    eventType: string;
    payloadJson: string;
    attempt: number;
    responseStatus: number | null;
    deliveredAt: string | null;
    deadLetteredAt: string | null;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO webhook_deliveries (
      id, webhook_id, event_type, payload_json, attempt,
      response_status, delivered_at, dead_lettered_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.webhookId,
      input.eventType,
      input.payloadJson,
      input.attempt,
      input.responseStatus,
      input.deliveredAt,
      input.deadLetteredAt,
      input.now
    ]
  );
}
