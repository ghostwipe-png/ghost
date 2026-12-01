import type { D1Database, Queue } from "@cloudflare/workers-types";
import type { UsageQueueMessage } from "../env.d";
import {
  FREE_DAILY_PROXY_QUOTA,
  PROXY_MAX_RESPONSE_BYTES,
  PROXY_TIMEOUT_MS
} from "../config/constants";
import {
  findProxyEndpoint,
  getDailyProxyCallCount,
  insertAutoTipIntent
} from "../db/queries/api-usage";
import { randomUuid } from "../lib/crypto";
import { badRequest, notFound, rateLimited } from "../lib/errors";
import { nowIso } from "../lib/time";
import { safeFetchSsrf } from "../lib/url";

export async function executeProxiedEndpoint(
  db: D1Database,
  usageQueue: Queue<UsageQueueMessage>,
  input: {
    projectId: string;
    projectOwnerId: string;
    donationUrl: string | null;
    endpointKey: string;
    callerIpHash: string;
    callerUserId: string | null;
    autoTipDryRun: boolean;
  }
): Promise<{ status: number; bodyText: string; contentType: string; latencyMs: number }> {
  const endpoint = await findProxyEndpoint(db, input.projectId, input.endpointKey);
  if (!endpoint) {
    throw notFound("Proxy endpoint not found or disabled");
  }

  const usedToday = await getDailyProxyCallCount(db, input.projectId);
  if (usedToday >= FREE_DAILY_PROXY_QUOTA) {
    throw rateLimited(
      `Daily proxy quota (${FREE_DAILY_PROXY_QUOTA} calls/day) reached for this project.`
    );
  }

  const started = Date.now();
  const createdAt = nowIso();
  let status = 502;
  let contentType = "application/json";
  let bodyText = "";

  try {
    const res = await safeFetchSsrf(endpoint.upstream_url, {
      method: "GET",
      timeoutMs: PROXY_TIMEOUT_MS,
      headers: {
        "User-Agent": "Ghost-ProxyGateway/2.0",
        "X-Ghost-Project": input.projectId,
        "X-Ghost-Caller": input.callerIpHash
      }
    });
    status = res.status;
    contentType = res.headers.get("Content-Type") ?? "application/json";
    const buf = await res.arrayBuffer();
    if (buf.byteLength > PROXY_MAX_RESPONSE_BYTES) {
      throw badRequest("Upstream response exceeded 1MB limit");
    }
    bodyText = new TextDecoder().decode(buf);
  } catch (err) {
    status = 502;
    bodyText = JSON.stringify({
      error: err instanceof Error ? err.message : "Upstream proxy failure"
    });
  }

  const latencyMs = Math.max(0, Date.now() - started);

  await usageQueue.send({
    id: randomUuid(),
    projectId: input.projectId,
    endpointKey: input.endpointKey,
    callerIpHash: input.callerIpHash,
    statusCode: status,
    latencyMs,
    createdAt
  });

  if (input.autoTipDryRun && input.donationUrl && status < 400) {
    await insertAutoTipIntent(db, {
      id: randomUuid(),
      projectId: input.projectId,
      callerUserId: input.callerUserId,
      donationUrl: input.donationUrl,
      now: createdAt
    });
  }

  return { status, bodyText, contentType, latencyMs };
}
