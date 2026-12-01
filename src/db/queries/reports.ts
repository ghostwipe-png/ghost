import type { D1Database } from "@cloudflare/workers-types";
import type {
  ReportReason,
  ReportRecord,
  ReportStatus,
  ReportTargetType
} from "../../types/models";
import { executeStmt, queryMany, queryOne } from "../client";

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  metadata_json: string;
  created_at: string;
}

export async function insertReport(
  db: D1Database,
  input: {
    id: string;
    reporterId: string;
    targetType: ReportTargetType;
    targetId: string;
    reason: ReportReason;
    note: string;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, note, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [
      input.id,
      input.reporterId,
      input.targetType,
      input.targetId,
      input.reason,
      input.note,
      input.now
    ]
  );
}

export async function listReports(
  db: D1Database,
  filters: { status?: ReportStatus; reason?: ReportReason; limit?: number }
): Promise<ReportRecord[]> {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filters.status) {
    clauses.push("status = ?");
    params.push(filters.status);
  }
  if (filters.reason) {
    clauses.push("reason = ?");
    params.push(filters.reason);
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  params.push(filters.limit ?? 50);
  return queryMany<ReportRecord>(
    db,
    `SELECT * FROM reports ${whereSql} ORDER BY created_at DESC LIMIT ?`,
    params
  );
}

export async function findReportById(db: D1Database, id: string): Promise<ReportRecord | null> {
  return queryOne<ReportRecord>(db, "SELECT * FROM reports WHERE id = ?", [id]);
}

export async function updateReportResolution(
  db: D1Database,
  input: {
    reportId: string;
    status: "dismissed" | "actioned";
    resolvedBy: string;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE reports SET status = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
    [input.status, input.resolvedBy, input.now, input.reportId]
  );
}

export async function insertAuditLog(
  db: D1Database,
  input: {
    id: string;
    actorId: string | null;
    action: string;
    targetType: string;
    targetId: string;
    reason: string;
    metadata?: Record<string, unknown>;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO audit_log (id, actor_id, action, target_type, target_id, reason, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.actorId,
      input.action,
      input.targetType,
      input.targetId,
      input.reason,
      JSON.stringify(input.metadata ?? {}),
      input.now
    ]
  );
}

export async function listAuditLog(db: D1Database, limit = 50): Promise<AuditLogEntry[]> {
  return queryMany<AuditLogEntry>(db, "SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?", [
    limit
  ]);
}
