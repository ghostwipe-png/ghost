import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryMany, queryOne } from "../client";

export interface HealthMonitorRow {
  id: string;
  project_id: string;
  url: string;
  label: string;
  enabled: number;
  created_at: string;
}

export interface HealthCheckRow {
  id: string;
  monitor_id: string;
  project_id: string;
  ok: number;
  status_code: number | null;
  latency_ms: number;
  error_message: string | null;
  checked_at: string;
}

export async function listEnabledMonitors(db: D1Database): Promise<HealthMonitorRow[]> {
  return queryMany<HealthMonitorRow>(
    db,
    `SELECT m.* FROM health_check_monitors m
     JOIN projects p ON p.id = m.project_id
     WHERE m.enabled = 1 AND p.deleted_at IS NULL AND p.status = 'published'`
  );
}

export async function listMonitorsByProject(
  db: D1Database,
  projectId: string
): Promise<HealthMonitorRow[]> {
  return queryMany<HealthMonitorRow>(
    db,
    "SELECT * FROM health_check_monitors WHERE project_id = ? ORDER BY created_at ASC",
    [projectId]
  );
}

export async function insertHealthMonitor(
  db: D1Database,
  input: { id: string; projectId: string; url: string; label: string; now: string }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO health_check_monitors (id, project_id, url, label, enabled, created_at)
     VALUES (?, ?, ?, ?, 1, ?)`,
    [input.id, input.projectId, input.url, input.label, input.now]
  );
}

export async function insertHealthCheck(
  db: D1Database,
  input: {
    id: string;
    monitorId: string;
    projectId: string;
    ok: boolean;
    statusCode: number | null;
    latencyMs: number;
    errorMessage: string | null;
    checkedAt: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO health_checks (id, monitor_id, project_id, ok, status_code, latency_ms, error_message, checked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.monitorId,
      input.projectId,
      input.ok ? 1 : 0,
      input.statusCode,
      input.latencyMs,
      input.errorMessage,
      input.checkedAt
    ]
  );
}

export async function getProjectHealthSummary(
  db: D1Database,
  projectId: string
): Promise<{
  uptime_24h: number;
  uptime_7d: number;
  uptime_30d: number;
  last_check_at: string | null;
  avg_latency_ms: number;
  checks: HealthCheckRow[];
}> {
  const checks = await queryMany<HealthCheckRow>(
    db,
    "SELECT * FROM health_checks WHERE project_id = ? ORDER BY checked_at DESC LIMIT 30",
    [projectId]
  );

  const calcUptime = async (hours: number): Promise<number> => {
    const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
    const row = await queryOne<{ total: number; passed: number }>(
      db,
      `SELECT COUNT(*) AS total, COALESCE(SUM(ok), 0) AS passed
       FROM health_checks WHERE project_id = ? AND checked_at >= ?`,
      [projectId, since]
    );
    if (!row || row.total === 0) return 100;
    return Number(((row.passed / row.total) * 100).toFixed(2));
  };

  const [u24, u7, u30] = await Promise.all([
    calcUptime(24),
    calcUptime(24 * 7),
    calcUptime(24 * 30)
  ]);
  const avgRow = await queryOne<{ avg_ms: number | null }>(
    db,
    "SELECT AVG(latency_ms) AS avg_ms FROM health_checks WHERE project_id = ?",
    [projectId]
  );

  return {
    uptime_24h: u24,
    uptime_7d: u7,
    uptime_30d: u30,
    last_check_at: checks[0]?.checked_at ?? null,
    avg_latency_ms: Math.round(avgRow?.avg_ms ?? 0),
    checks
  };
}
