import type { D1Database } from "@cloudflare/workers-types";
import { insertHealthCheck, listEnabledMonitors } from "../db/queries/health-checks";
import { randomUuid } from "../lib/crypto";
import { nowIso } from "../lib/time";
import { safeFetchSsrf } from "../lib/url";

export async function runScheduledHealthChecks(db: D1Database): Promise<number> {
  const monitors = await listEnabledMonitors(db);
  for (const m of monitors) {
    const started = Date.now();
    const checkedAt = nowIso();
    let ok = false;
    let statusCode: number | null = null;
    let errorMessage: string | null = null;

    try {
      const res = await safeFetchSsrf(m.url, {
        method: "GET",
        timeoutMs: 8000,
        headers: { "User-Agent": "Ghost-HealthMonitor/2.0" }
      });
      statusCode = res.status;
      ok = res.status >= 200 && res.status < 300;
      if (!ok) errorMessage = `HTTP ${res.status}`;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message.slice(0, 200) : "Health check error";
    }

    const latencyMs = Math.max(0, Date.now() - started);
    await insertHealthCheck(db, {
      id: randomUuid(),
      monitorId: m.id,
      projectId: m.project_id,
      ok,
      statusCode,
      latencyMs,
      errorMessage,
      checkedAt
    });
  }
  return monitors.length;
}
