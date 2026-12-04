import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { queryOne } from "../../../db/client";
import type { AuthContext } from "../../../middleware/auth";

interface PingRow {
  ok: number;
}

interface CountRow {
  total: number;
}

export const statusDiagnosticsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

statusDiagnosticsRoutes.get("/diagnostics", async (c) => {
  const startedAt = Date.now();
  const flags = getFeatureFlags(c.env);

  let d1Status: "up" | "degraded" = "up";
  let d1LatencyMs = 0;
  let publishedProjectsCount: number | null = null;

  try {
    const t0 = Date.now();
    const ping = await queryOne<PingRow>(c.env.DB, "SELECT 1 AS ok");
    if (!ping || ping.ok !== 1) {
      d1Status = "degraded";
    }
    const counts = await queryOne<CountRow>(
      c.env.DB,
      "SELECT COUNT(*) AS total FROM projects WHERE status = 'published' AND visibility = 'public' AND deleted_at IS NULL"
    );
    publishedProjectsCount = counts?.total ?? 0;
    d1LatencyMs = Date.now() - t0;
  } catch {
    d1Status = "degraded";
  }

  let kvStatus: "up" | "degraded" | "unconfigured" = c.env.KV ? "up" : "unconfigured";
  let kvLatencyMs = 0;

  if (c.env.KV) {
    try {
      const t0 = Date.now();
      await c.env.KV.get("health:probe");
      kvLatencyMs = Date.now() - t0;
    } catch {
      kvStatus = "degraded";
    }
  }

  const hasWorkersAi = Boolean((c.env as { AI?: unknown }).AI);

  const bindings = {
    d1: d1Status,
    kv: kvStatus,
    r2_media: c.env.MEDIA_BUCKET ? "configured" : "unconfigured",
    webhook_queue: c.env.WEBHOOK_QUEUE ? "configured" : "unconfigured",
    workers_ai: hasWorkersAi ? "configured" : "unconfigured"
  };

  const overallStatus = d1Status === "up" && kvStatus !== "degraded" ? "healthy" : "degraded";

  return c.json(
    {
      status: overallStatus,
      checked_at: new Date().toISOString(),
      total_duration_ms: Date.now() - startedAt,
      metrics: {
        d1_latency_ms: d1LatencyMs,
        kv_latency_ms: kvLatencyMs,
        public_published_projects: publishedProjectsCount
      },
      bindings,
      feature_flags: flags
    },
    overallStatus === "healthy" ? 200 : 503
  );
});
