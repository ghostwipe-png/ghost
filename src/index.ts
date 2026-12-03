import type { ExecutionContext, MessageBatch, ScheduledEvent } from "@cloudflare/workers-types";
import type { EmailQueueMessage, Env, UsageQueueMessage, WebhookQueueMessage } from "./env.d";
import { createApp } from "./app";
import { flushUsageBatch } from "./db/queries/api-usage";
import { nowIso } from "./lib/time";
import { dispatchTransactionalEmail } from "./services/email";
import { deliverWebhookAttempt } from "./services/webhook-delivery";
import { runScheduledHealthChecks } from "./services/health-check";
import { recomputeReputationsAndBadges } from "./services/reputation";
import { buildAndCacheSitemap } from "./services/sitemap";
import { getFeatureFlags } from "./config/feature-flags";

const app = createApp();

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> | Response {
    return app.fetch(request, env, ctx);
  },

  async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
    if (batch.queue === "ghost-email-queue") {
      for (const msg of batch.messages) {
        try {
          const data = msg.body as EmailQueueMessage;
          await dispatchTransactionalEmail(env, data);
          msg.ack();
        } catch (err) {
          console.error(
            JSON.stringify({
              level: "error",
              queue: batch.queue,
              messageId: msg.id,
              error: err instanceof Error ? err.message : String(err)
            })
          );
          msg.retry();
        }
      }
      return;
    }

    if (batch.queue === "ghost-webhook-queue") {
      for (const msg of batch.messages) {
        try {
          const data = msg.body as WebhookQueueMessage;
          await deliverWebhookAttempt(env.DB, env.WEBHOOK_QUEUE, data);
          msg.ack();
        } catch (err) {
          console.error(
            JSON.stringify({
              level: "error",
              queue: batch.queue,
              messageId: msg.id,
              error: err instanceof Error ? err.message : String(err)
            })
          );
          msg.retry();
        }
      }
      return;
    }

    if (batch.queue === "ghost-usage-queue") {
      try {
        const items = batch.messages.map((m) => m.body as UsageQueueMessage);
        await flushUsageBatch(env.DB, items);
        for (const m of batch.messages) {
          m.ack();
        }
      } catch (err) {
        console.error(
          JSON.stringify({
            level: "error",
            queue: batch.queue,
            count: batch.messages.length,
            error: err instanceof Error ? err.message : String(err)
          })
        );
        for (const m of batch.messages) {
          m.retry();
        }
      }
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const flags = getFeatureFlags(env);
    const now = nowIso();

    if (event.cron === "*/5 * * * *") {
      if (flags.statusDashboard) {
        ctx.waitUntil(runScheduledHealthChecks(env.DB));
      }
      return;
    }

    if (event.cron === "0 2 * * *") {
      const purgeBefore = new Date(Date.now() - 30 * 86400 * 1000).toISOString();
      ctx.waitUntil(
        (async () => {
          await env.DB.batch([
            env.DB.prepare(
              "DELETE FROM sessions WHERE expires_at < ? OR revoked_at IS NOT NULL"
            ).bind(now),
            env.DB.prepare(
              "DELETE FROM email_tokens WHERE expires_at < ? OR used_at IS NOT NULL"
            ).bind(now),
            env.DB.prepare(
              "DELETE FROM projects WHERE deleted_at IS NOT NULL AND deleted_at < ?"
            ).bind(purgeBefore)
          ]);
          if (flags.reputation) {
            await recomputeReputationsAndBadges(env.DB);
          }
          await buildAndCacheSitemap(env.DB, env.KV, env.APP_URL);
        })()
      );
    }
  }
};
