import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt } from "../db/client";
import { softDeleteCommentWithCount } from "../db/queries/comments";
import { softDeleteProject } from "../db/queries/projects";
import { findReportById, insertAuditLog, updateReportResolution } from "../db/queries/reports";
import { banUser, suspendUser } from "../db/queries/users";
import { randomUuid } from "../lib/crypto";
import { badRequest, notFound } from "../lib/errors";
import { addSecondsIso, nowIso } from "../lib/time";

export async function resolveModerationReport(
  db: D1Database,
  input: {
    reportId: string;
    actorId: string;
    status: "dismissed" | "actioned";
    action: "none" | "soft_delete_target" | "suspend_user" | "ban_user";
    suspendDays?: number;
    reason: string;
  }
): Promise<void> {
  const report = await findReportById(db, input.reportId);
  if (!report) throw notFound("Report not found");

  const now = nowIso();
  await updateReportResolution(db, {
    reportId: report.id,
    status: input.status,
    resolvedBy: input.actorId,
    now
  });

  if (input.status === "actioned" && input.action !== "none") {
    if (input.action === "soft_delete_target") {
      if (report.target_type === "project") {
        await softDeleteProject(db, report.target_id, now);
      } else if (report.target_type === "comment") {
        const c = await db
          .prepare("SELECT project_id FROM comments WHERE id = ?")
          .bind(report.target_id)
          .first<{ project_id: string }>();
        if (c) {
          await softDeleteCommentWithCount(db, report.target_id, c.project_id, now);
        }
      } else if (report.target_type === "review") {
        await executeStmt(db, "DELETE FROM reviews WHERE id = ?", [report.target_id]);
      }
    } else if (input.action === "suspend_user") {
      const targetUserId = report.target_type === "user" ? report.target_id : null;
      if (!targetUserId) throw badRequest("suspend_user requires a user report target");
      const days = input.suspendDays ?? 7;
      await suspendUser(db, targetUserId, addSecondsIso(days * 86400), now);
    } else if (input.action === "ban_user") {
      const targetUserId = report.target_type === "user" ? report.target_id : null;
      if (!targetUserId) throw badRequest("ban_user requires a user report target");
      await banUser(db, targetUserId, now);
    }
  }

  await insertAuditLog(db, {
    id: randomUuid(),
    actorId: input.actorId,
    action: `report.${input.status}:${input.action}`,
    targetType: report.target_type,
    targetId: report.target_id,
    reason: input.reason,
    metadata: { reportId: report.id },
    now
  });
}
