import type { D1Database, KVNamespace, Queue, R2Bucket, Fetcher } from "@cloudflare/workers-types";

export interface EmailQueueMessage {
  kind: "verify" | "reset" | "security_alert";
  to: string;
  username: string;
  tokenOrIp: string;
}

export interface WebhookQueueMessage {
  deliveryId: string;
  webhookId: string;
  url: string;
  secretHash: string;
  eventType: string;
  payloadJson: string;
  attempt: number;
}

export interface UsageQueueMessage {
  id: string;
  projectId: string;
  endpointKey: string;
  callerIpHash: string;
  statusCode: number;
  latencyMs: number;
  createdAt: string;
}

export interface Env {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  KV: KVNamespace;
  ASSETS: Fetcher;

  EMAIL_QUEUE: Queue<EmailQueueMessage>;
  WEBHOOK_QUEUE: Queue<WebhookQueueMessage>;
  USAGE_QUEUE: Queue<UsageQueueMessage>;

  APP_NAME: string;
  APP_URL: string;
  ENVIRONMENT: string;
  EMAIL_PROVIDER_MODE: "console" | "webhook";
  EMAIL_FROM: string;
  TURNSTILE_SITE_KEY: string;

  FEATURE_STATUS_DASHBOARD?: string;
  FEATURE_PROXY_GATEWAY?: string;
  FEATURE_AUTO_TIP_DRY_RUN?: string;
  FEATURE_WEBHOOKS?: string;
  FEATURE_EMBEDS?: string;
  FEATURE_REPUTATION?: string;
  FEATURE_BADGES?: string;
  FEATURE_TEAMS?: string;
  FEATURE_ADVANCED_SEARCH?: string;
  FEATURE_ANALYTICS?: string;
  FEATURE_ONBOARDING?: string;
  FEATURE_I18N?: string;

  SESSION_SECRET?: string;
  CSRF_SECRET?: string;
  IP_HASH_SALT?: string;
  TURNSTILE_SECRET_KEY?: string;
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_WEBHOOK_TOKEN?: string;
  GITHUB_TOKEN?: string;
  ADMIN_SEED_PASSWORD?: string;

  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
}
