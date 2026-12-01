import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { listReports } from "../../../db/queries/reports";
import { badRequest } from "../../../lib/errors";
import { resolveReportSchema } from "../../../lib/validators";
import { requireRole, type AuthContext } from "../../../middleware/auth";
import { resolveModerationReport } from "../../../services/moderation";
import type { ReportReason, ReportStatus } from "../../../types/models";

export const adminReportsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

adminReportsRoutes.get("/", requireRole("moderator", "admin"), async (c) => {
  const status = c.req.query("status") as ReportStatus | undefined;
  const reason = c.req.query("reason") as ReportReason | undefined;
  const items = await listReports(c.env.DB, { status, reason, limit: 100 });
  return c.json({ items });
});

adminReportsRoutes.post("/:id/resolve", requireRole("moderator", "admin"), async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = resolveReportSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid resolution payload", parsed.error.flatten());
  }

  await resolveModerationReport(c.env.DB, {
    reportId: c.req.param("id"),
    actorId: auth.user.id,
    status: parsed.data.status,
    action: parsed.data.action,
    suspendDays: parsed.data.suspend_days,
    reason: parsed.data.reason
  });

  return c.json({ resolved: true });
});
