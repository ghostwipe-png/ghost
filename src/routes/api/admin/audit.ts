import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { listAuditLog } from "../../../db/queries/reports";
import { requireRole, type AuthContext } from "../../../middleware/auth";

export const adminAuditRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

adminAuditRoutes.get("/", requireRole("admin"), async (c) => {
  const items = await listAuditLog(c.env.DB, 100);
  return c.json({ items });
});
