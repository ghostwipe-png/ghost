import type { D1Database } from "@cloudflare/workers-types";
import type { UsageQueueMessage } from "../../env.d";
import { executeStmt, prep, queryOne } from "../client";
import { runBatch } from "../transactions";
import { todayUtcDateStr } from "../../lib/time";

export interface ProxyEndpointRow {
  id: string;
  project_id: string;
  endpoint_key: string;
  upstream_url: string;
  enabled: number;
  created_at: string;
}

export async function findProxyEndpoint(
  db: D1Database,
  projectId: string,
  endpointKey: string
): Promise<ProxyEndpointRow | null> {
  return queryOne<ProxyEndpointRow>(
    db,
    "SELECT * FROM proxy_endpoints WHERE project_id = ? AND endpoint_key = ? AND enabled = 1",
    [projectId, endpointKey]
  );
}

export async function getDailyProxyCallCount(
  db: D1Database,
  projectId: string,
  dayUtc = todayUtcDateStr()
): Promise<number> {
  const row = await queryOne<{ call_count: number }>(
    db,
    "SELECT call_count FROM api_usage_daily WHERE project_id = ? AND day_utc = ?",
    [projectId, dayUtc]
  );
  return row?.call_count ?? 0;
}

export async function flushUsageBatch(db: D1Database, items: UsageQueueMessage[]): Promise<void> {
  if (items.length === 0) return;
  const stmts = [];
  for (const item of items) {
    const dayUtc = item.createdAt.slice(0, 10);
    const isErr = item.statusCode >= 400 ? 1 : 0;
    stmts.push(
      prep(
        db,
        `INSERT INTO api_usage (id, project_id, endpoint_key, caller_ip_hash, status_code, latency_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.projectId,
          item.endpointKey,
          item.callerIpHash,
          item.statusCode,
          item.latencyMs,
          item.createdAt
        ]
      )
    );
    stmts.push(
      prep(
        db,
        `INSERT INTO api_usage_daily (project_id, day_utc, call_count, error_count, avg_latency_ms)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(project_id, day_utc) DO UPDATE SET
           call_count = call_count + 1,
           error_count = error_count + excluded.error_count,
           avg_latency_ms = ROUND(((avg_latency_ms * call_count) + excluded.avg_latency_ms) / (call_count + 1), 2)`,
        [item.projectId, dayUtc, isErr, item.latencyMs]
      )
    );
  }
  await runBatch(db, stmts);
}

export async function insertAutoTipIntent(
  db: D1Database,
  input: {
    id: string;
    projectId: string;
    callerUserId: string | null;
    donationUrl: string;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO auto_tip_intents (id, project_id, caller_user_id, donation_url, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [input.id, input.projectId, input.callerUserId, input.donationUrl, input.now]
  );
}
