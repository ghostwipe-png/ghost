import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { insertReport } from "../../../db/queries/reports";
import { randomUuid } from "../../../lib/crypto";
import { badRequest } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { createReportSchema } from "../../../lib/validators";
import { requireAuth, type AuthContext } from "../../../middleware/auth";

export const reportsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

reportsRoutes.post("/", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = createReportSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid report payload", parsed.error.flatten());
  }

  const reportId = randomUuid();
  await insertReport(c.env.DB, {
    id: reportId,
    reporterId: auth.user.id,
    targetType: parsed.data.target_type,
    targetId: parsed.data.target_id,
    reason: parsed.data.reason,
    note: parsed.data.note,
    now: nowIso()
  });

  return c.json({ id: reportId, status: "pending" }, 201);
});
