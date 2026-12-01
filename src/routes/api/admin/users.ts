import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../../../env.d";
import { banUser, findUserById, suspendUser } from "../../../db/queries/users";
import { insertAuditLog } from "../../../db/queries/reports";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { addSecondsIso, nowIso } from "../../../lib/time";
import { requireRole, type AuthContext } from "../../../middleware/auth";

const userModSchema = z.object({
  action: z.enum(["suspend", "ban"]),
  days: z.number().int().min(1).max(365).optional(),
  reason: z.string().trim().min(1).max(500)
});

export const adminUsersRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

adminUsersRoutes.post("/:id/moderate", requireRole("admin"), async (c) => {
  const auth = c.get("auth")!;
  const target = await findUserById(c.env.DB, c.req.param("id"));
  if (!target) throw notFound("User not found");

  const raw = await c.req.json().catch(() => null);
  const parsed = userModSchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Invalid moderation request", parsed.error.flatten());

  const now = nowIso();
  if (parsed.data.action === "suspend") {
    const days = parsed.data.days ?? 7;
    await suspendUser(c.env.DB, target.id, addSecondsIso(days * 86400), now);
  } else {
    await banUser(c.env.DB, target.id, now);
  }

  await insertAuditLog(c.env.DB, {
    id: randomUuid(),
    actorId: auth.user.id,
    action: `user.${parsed.data.action}`,
    targetType: "user",
    targetId: target.id,
    reason: parsed.data.reason,
    metadata: { days: parsed.data.days ?? null },
    now
  });

  return c.json({ ok: true });
});
