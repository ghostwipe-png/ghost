import type { D1Database, Queue } from "@cloudflare/workers-types";
import type { WebhookQueueMessage } from "../env.d";
import { listActiveWebhooksForEvent, recordWebhookDelivery } from "../db/queries/webhooks";
import { decryptSecret, hmacSha256Hex, randomUuid } from "../lib/crypto";
import { nowIso } from "../lib/time";
import { safeFetchSsrf } from "../lib/url";
import type { WebhookEventType } from "../types/models";

const MAX_ATTEMPTS = 3;

export async function enqueueWebhookEvent(
  db: D1Database,
  queue: Queue<WebhookQueueMessage>,
  input: {
    ownerUserId: string;
    eventType: WebhookEventType;
    payload: Record<string, unknown>;
  }
): Promise<void> {
  const hooks = await listActiveWebhooksForEvent(db, input.ownerUserId, input.eventType);
  const payloadJson = JSON.stringify({
    event: input.eventType,
    timestamp: nowIso(),
    data: input.payload
  });

  for (const h of hooks) {
    await queue.send({
      deliveryId: randomUuid(),
      webhookId: h.id,
      url: h.url,
      secretHash: h.secret_hash,
      eventType: input.eventType,
      payloadJson,
      attempt: 1
    });
  }
}

export async function deliverWebhookAttempt(
  db: D1Database,
  queue: Queue<WebhookQueueMessage>,
  msg: WebhookQueueMessage,
  encryptionKey?: string
): Promise<void> {
  const now = nowIso();
  const unixTs = Math.floor(Date.now() / 1000).toString();
  const signingKey = await decryptSecret(msg.secretHash, encryptionKey);
  const signature = await hmacSha256Hex(signingKey, msg.payloadJson);
  const timestampedSignature = await hmacSha256Hex(signingKey, `${unixTs}.${msg.payloadJson}`);

  let statusCode: number | null = null;
  let delivered = false;

  try {
    const res = await safeFetchSsrf(msg.url, {
      method: "POST",
      timeoutMs: 8000,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Ghost-Webhooks/1.1",
        "X-Ghost-Event": msg.eventType,
        "X-Ghost-Delivery": msg.deliveryId,
        "X-Ghost-Timestamp": unixTs,
        "X-Ghost-Signature": `sha256=${signature}`,
        "X-Ghost-Signature-256": `t=${unixTs},v1=${timestampedSignature}`
      },
      body: msg.payloadJson
    });
    statusCode = res.status;
    delivered = res.status >= 200 && res.status < 300;
  } catch {
    delivered = false;
  }

  if (delivered) {
    await recordWebhookDelivery(db, {
      id: msg.deliveryId,
      webhookId: msg.webhookId,
      eventType: msg.eventType,
      payloadJson: msg.payloadJson,
      attempt: msg.attempt,
      responseStatus: statusCode,
      deliveredAt: now,
      deadLetteredAt: null,
      now
    });
    return;
  }

  const shouldRetry =
    msg.attempt < MAX_ATTEMPTS && (statusCode === null || statusCode === 429 || statusCode >= 500);

  if (shouldRetry) {
    await recordWebhookDelivery(db, {
      id: msg.deliveryId,
      webhookId: msg.webhookId,
      eventType: msg.eventType,
      payloadJson: msg.payloadJson,
      attempt: msg.attempt,
      responseStatus: statusCode,
      deliveredAt: null,
      deadLetteredAt: null,
      now
    });
    const delaySec = Math.pow(2, msg.attempt) * 15;
    await queue.send(
      {
        ...msg,
        deliveryId: randomUuid(),
        attempt: msg.attempt + 1
      },
      { delaySeconds: delaySec }
    );
  } else {
    await recordWebhookDelivery(db, {
      id: msg.deliveryId,
      webhookId: msg.webhookId,
      eventType: msg.eventType,
      payloadJson: msg.payloadJson,
      attempt: msg.attempt,
      responseStatus: statusCode,
      deliveredAt: null,
      deadLetteredAt: now,
      now
    });
  }
}
